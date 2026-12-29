import { NextRequest, NextResponse } from "next/server";
import {
  MAX_PAYLOAD_BYTES,
  checkRateLimit,
  getAiGovernancePolicy,
  getAuthMode,
  getGovernanceSchedule,
  listAgentJobs,
  listAlertRules,
  listFleetNodes,
  listPendingApprovals,
  listRotatingBackups,
  readRotatingBackup,
  recordAudit,
  saveAiDiagnostic,
  updateGovernanceSchedule,
  verifyWebhookAuth,
  writeRotatingBackupSnapshot,
} from "@/lib/automation-store";
import { evaluateFleetAlerts } from "@/lib/mcp-server";

export async function GET(req: NextRequest) {
  const downloadBackup = req.nextUrl.searchParams.get("downloadBackup")?.trim();
  if (downloadBackup) {
    const auth = verifyWebhookAuth(req, "");
    if (!auth.allowed) {
      return NextResponse.json({ ok: false, error: auth.reason || "Unauthorized." }, { status: 401 });
    }
    const content = readRotatingBackup(downloadBackup);
    if (!content) {
      return NextResponse.json({ ok: false, error: "Backup snapshot not found." }, { status: 404 });
    }
    return new Response(content, {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="${downloadBackup.replace(/[^a-zA-Z0-9._-]/g, "")}"`,
        "Cache-Control": "no-store",
      },
    });
  }

  return NextResponse.json(
    {
      ok: true,
      schedule: getGovernanceSchedule(),
      rotatingBackups: listRotatingBackups(),
      authHardening: {
        authMode: getAuthMode(),
        failClosedEnabled: process.env.RUNIX_REQUIRE_AUTH === "1",
        hmacConfigured: Boolean(process.env.RUNIX_WEBHOOK_SECRET?.trim()),
        bearerConfigured: Boolean(process.env.RUNIX_AUTOMATION_TOKEN?.trim()),
      },
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

export async function PUT(req: NextRequest) {
  const rate = checkRateLimit(req);
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: `Rate limit exceeded. Retry in ${rate.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  const rawBody = await req.text();
  if (Buffer.byteLength(rawBody, "utf8") > MAX_PAYLOAD_BYTES) {
    return NextResponse.json({ ok: false, error: "Payload exceeds 64 KB limit." }, { status: 413 });
  }

  const auth = verifyWebhookAuth(req, rawBody);
  if (!auth.allowed) {
    return NextResponse.json({ ok: false, error: auth.reason || "Unauthorized." }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  const schedule = updateGovernanceSchedule({
    enabled: typeof body.enabled === "boolean" ? body.enabled : undefined,
    intervalMinutes: typeof body.intervalMinutes === "number" ? body.intervalMinutes : undefined,
    dryRunOnly: typeof body.dryRunOnly === "boolean" ? body.dryRunOnly : undefined,
    cooldownMinutes: typeof body.cooldownMinutes === "number" ? body.cooldownMinutes : undefined,
    autoBackupEnabled:
      typeof body.autoBackupEnabled === "boolean" ? body.autoBackupEnabled : undefined,
    maxBackups: typeof body.maxBackups === "number" ? body.maxBackups : undefined,
  });

  recordAudit({
    actor: auth.actor,
    source: "governance_schedule_api",
    action: "governance.schedule_update",
    target: "governance_schedule",
    status: "ok",
    detail: `enabled=${schedule.enabled} interval=${schedule.intervalMinutes}m dryRun=${schedule.dryRunOnly} autoBackup=${schedule.autoBackupEnabled}`,
  });

  return NextResponse.json({ ok: true, schedule }, { status: 200 });
}

export async function POST(req: NextRequest) {
  const rate = checkRateLimit(req);
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: `Rate limit exceeded. Retry in ${rate.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  const rawBody = await req.text();
  if (Buffer.byteLength(rawBody, "utf8") > MAX_PAYLOAD_BYTES) {
    return NextResponse.json({ ok: false, error: "Payload exceeds 64 KB limit." }, { status: 413 });
  }

  const auth = verifyWebhookAuth(req, rawBody);
  if (!auth.allowed) {
    return NextResponse.json({ ok: false, error: auth.reason || "Unauthorized." }, { status: 401 });
  }

  let body: Record<string, unknown> = {};
  if (rawBody.trim()) {
    try {
      body = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
    }
  }

  const schedule = getGovernanceSchedule();

  if (body.action === "rotate_backup") {
    const snap = writeRotatingBackupSnapshot(schedule.maxBackups);
    if (!snap) {
      return NextResponse.json(
        { ok: false, error: "Failed to write rotating backup snapshot." },
        { status: 500 }
      );
    }
    recordAudit({
      actor: auth.actor,
      source: "governance_schedule_api",
      action: "backup.rotate",
      target: snap.filename,
      status: "ok",
      detail: `Saved rotating snapshot (${snap.sizeBytes} bytes, keeping ${schedule.maxBackups}).`,
    });
    return NextResponse.json(
      { ok: true, snapshot: snap, rotatingBackups: listRotatingBackups() },
      { status: 200 }
    );
  }

  // Cooldown guard unless explicitly forced
  const force = body.force === true;
  if (!force && schedule.lastRunAt) {
    const elapsedMin = (Date.now() - Date.parse(schedule.lastRunAt)) / 60_000;
    if (Number.isFinite(elapsedMin) && elapsedMin < schedule.cooldownMinutes) {
      return NextResponse.json(
        {
          ok: true,
          skipped: true,
          reason: `Cooldown active (${Math.ceil(schedule.cooldownMinutes - elapsedMin)} min remaining).`,
          schedule,
        },
        { status: 200 }
      );
    }
  }

  // Deterministic policy sweep (safe, zero-token dry run)
  const policy = getAiGovernancePolicy();
  const nodes = listFleetNodes();
  const alertRules = listAlertRules();
  const activeAlerts = alertRules.enabled ? evaluateFleetAlerts(nodes, alertRules) : [];
  const failedJobs = listAgentJobs({ limit: 50 }).filter(
    (j) => j.status === "failed" || j.status === "dead_letter"
  );
  const pendingApprovals = listPendingApprovals().filter((a) => a.status === "pending");

  const violations: string[] = [];
  for (const n of nodes) {
    if (n.thermalC !== null && n.thermalC >= policy.maxThermalC) {
      violations.push(`${n.id}: thermal ${n.thermalC}°C >= policy ${policy.maxThermalC}°C`);
    }
    if (n.batteryPercent !== null && n.batteryPercent <= policy.minBatteryPercent) {
      violations.push(`${n.id}: battery ${n.batteryPercent}% <= policy ${policy.minBatteryPercent}%`);
    }
  }
  if (getAuthMode() === "open_preview") {
    violations.push("auth: open_preview mode active (configure RUNIX_AUTOMATION_TOKEN before public publish)");
  }

  const penalty =
    violations.length * 10 + activeAlerts.length * 5 + failedJobs.length * 5 + pendingApprovals.length * 2;
  const complianceScore = Math.max(0, Math.min(100, 100 - penalty));
  const summary =
    violations.length === 0 && activeAlerts.length === 0
      ? `Sweep clean across ${nodes.length} node(s). Score ${complianceScore}/100.`
      : `${violations.length} violation(s), ${activeAlerts.length} alert(s), ${failedJobs.length} failed/DLQ job(s). Score ${complianceScore}/100.`;

  const nowIso = new Date().toISOString();
  const backupMeta = schedule.autoBackupEnabled ? writeRotatingBackupSnapshot(schedule.maxBackups) : null;

  const updatedSchedule = updateGovernanceSchedule({
    lastRunAt: nowIso,
    nextRunAt: schedule.enabled
      ? new Date(Date.now() + schedule.intervalMinutes * 60_000).toISOString()
      : null,
    lastStatus: "ok",
    lastSummary: summary,
    lastComplianceScore: complianceScore,
  });

  const diagnostic = saveAiDiagnostic({
    mode: "governance",
    nodeId: null,
    title: `Scheduled Governance Sweep (${schedule.dryRunOnly ? "DRY RUN" : "ENFORCED"})`,
    summary,
    riskScore: 100 - complianceScore,
    modelUsed: "deterministic-policy-sweep",
    memoryIdsUsed: [],
    savedMemoryId: null,
    details: { violations, activeAlertsCount: activeAlerts.length, failedJobsCount: failedJobs.length, backupFilename: backupMeta?.filename ?? null },
  });

  recordAudit({
    actor: auth.actor,
    source: "governance_schedule_api",
    action: "governance.sweep",
    target: diagnostic.id,
    status: "ok",
    detail: summary,
  });

  return NextResponse.json(
    {
      ok: true,
      skipped: false,
      complianceScore,
      violations,
      summary,
      backupMeta,
      schedule: updatedSchedule,
      rotatingBackups: listRotatingBackups(),
      diagnostic,
    },
    { status: 200 }
  );
}
