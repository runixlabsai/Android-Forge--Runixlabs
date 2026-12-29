import { NextRequest, NextResponse } from "next/server";
import {
  MAX_PAYLOAD_BYTES,
  checkRateLimit,
  createAiMemory,
  enqueueAgentJob,
  formatMemoriesForPrompt,
  getAiGovernancePolicy,
  listAgentJobs,
  listAiDiagnostics,
  listAlertRules,
  listAuditLogs,
  listFleetNodes,
  listPendingApprovals,
  listPlaybooks,
  recordAudit,
  saveAiDiagnostic,
  searchAiMemories,
  updateAiGovernancePolicy,
  verifyWebhookAuth,
} from "@/lib/automation-store";
import {
  DEFAULT_GEMINI_MODEL,
  classifyGeminiError,
  getServerGeminiClient,
  isGeminiConfigured,
} from "@/lib/gemini-client";
import { evaluateFleetAlerts } from "@/lib/mcp-server";

const GOVERNANCE_SCHEMA = {
  type: "object",
  properties: {
    complianceScore: { type: "integer", description: "0-100 fleet governance compliance score" },
    riskLevel: { type: "string", enum: ["LOW", "MODERATE", "HIGH", "CRITICAL"] },
    summary: { type: "string", description: "Concise executive summary of current governance posture" },
    findings: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          severity: { type: "string", enum: ["INFO", "WARNING", "CRITICAL"] },
          nodeId: { type: "string" },
          evidence: { type: "string" },
          recommendation: { type: "string" },
          suggestedJobAction: { type: "string" },
        },
        required: ["title", "severity", "evidence", "recommendation"],
      },
    },
    memoryCandidate: {
      type: "object",
      properties: {
        title: { type: "string" },
        content: { type: "string" },
        tags: { type: "array", items: { type: "string" } },
      },
      required: ["title", "content"],
    },
  },
  required: ["complianceScore", "riskLevel", "summary", "findings"],
};

export async function GET() {
  const nodes = listFleetNodes();
  const alertRules = listAlertRules();
  const activeAlerts = alertRules.enabled ? evaluateFleetAlerts(nodes, alertRules) : [];
  const approvals = listPendingApprovals();
  const jobs = listAgentJobs({ limit: 50 });
  const policy = getAiGovernancePolicy();
  const diagnostics = listAiDiagnostics("governance", 15);

  return NextResponse.json(
    {
      ok: true,
      geminiConfigured: isGeminiConfigured(),
      policy,
      snapshot: {
        nodesCount: nodes.length,
        activeAlertsCount: activeAlerts.length,
        pendingApprovalsCount: approvals.filter((a) => a.status === "pending").length,
        failedOrDeadJobsCount: jobs.filter(
          (j) => j.status === "failed" || j.status === "dead_letter"
        ).length,
        playbooksCount: listPlaybooks().length,
      },
      diagnostics,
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
    return NextResponse.json(
      { ok: false, error: "Payload exceeds 64 KB limit." },
      { status: 413 }
    );
  }

  const auth = verifyWebhookAuth(req, rawBody);
  if (!auth.allowed) {
    return NextResponse.json(
      { ok: false, error: auth.reason || "Unauthorized." },
      { status: 401 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  const policy = updateAiGovernancePolicy({
    maxThermalC: typeof body.maxThermalC === "number" ? body.maxThermalC : undefined,
    minBatteryPercent:
      typeof body.minBatteryPercent === "number" ? body.minBatteryPercent : undefined,
    enforceIdempotency:
      typeof body.enforceIdempotency === "boolean" ? body.enforceIdempotency : undefined,
    requireApprovalForMutating:
      typeof body.requireApprovalForMutating === "boolean"
        ? body.requireApprovalForMutating
        : undefined,
    allowAutonomousJobEnqueue:
      typeof body.allowAutonomousJobEnqueue === "boolean"
        ? body.allowAutonomousJobEnqueue
        : undefined,
    memoryAutoCapture:
      typeof body.memoryAutoCapture === "boolean" ? body.memoryAutoCapture : undefined,
    maxContextMemories:
      typeof body.maxContextMemories === "number" ? body.maxContextMemories : undefined,
  });

  recordAudit({
    actor: auth.actor,
    source: "ai_governance_api",
    action: "governance.policy_update",
    target: "ai_governance_policy",
    status: "ok",
    detail: `maxTemp=${policy.maxThermalC}°C minBat=${policy.minBatteryPercent}% autoJob=${policy.allowAutonomousJobEnqueue}`,
  });

  return NextResponse.json({ ok: true, policy }, { status: 200 });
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
    return NextResponse.json(
      { ok: false, error: "Payload exceeds 64 KB limit." },
      { status: 413 }
    );
  }

  const auth = verifyWebhookAuth(req, rawBody);
  if (!auth.allowed) {
    return NextResponse.json(
      { ok: false, error: auth.reason || "Unauthorized." },
      { status: 401 }
    );
  }

  let body: Record<string, unknown> = {};
  if (rawBody.trim()) {
    try {
      body = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
    }
  }

  const focusArea =
    typeof body.focusArea === "string" && body.focusArea.trim()
      ? body.focusArea.trim().slice(0, 400)
      : "Full fleet thermal, battery, idempotency, approval gates, and operational resilience audit.";

  const policy = getAiGovernancePolicy();
  const nodes = listFleetNodes();
  const alertRules = listAlertRules();
  const activeAlerts = alertRules.enabled ? evaluateFleetAlerts(nodes, alertRules) : [];
  const playbooks = listPlaybooks();
  const approvals = listPendingApprovals().filter((a) => a.status === "pending");
  const jobs = listAgentJobs({ limit: 20 });
  const recentAudit = listAuditLogs(20);
  const memories = searchAiMemories(`governance policy thermal battery ${focusArea}`, {
    limit: policy.maxContextMemories,
  });

  try {
    const ai = getServerGeminiClient();
    const input = [
      `Focus Area: ${focusArea}`,
      `\nActive Governance Policy:\n${JSON.stringify(policy, null, 2)}`,
      `\nPersistent AI Memory Context:\n${formatMemoriesForPrompt(memories)}`,
      `\nFleet Nodes (${nodes.length}):\n${JSON.stringify(
        nodes.map((n) => ({
          id: n.id,
          name: n.name,
          platform: n.platform,
          thermalC: n.thermalC,
          batteryPercent: n.batteryPercent,
          wakeLock: n.wakeLock,
          tailscaleIp: n.tailscaleIp ?? null,
          lastSeen: n.lastSeen,
        })),
        null,
        2
      )}`,
      `\nActive Alerts (${activeAlerts.length}):\n${JSON.stringify(activeAlerts, null, 2)}`,
      `\nPending Approvals (${approvals.length}):\n${JSON.stringify(
        approvals.map((a) => ({ id: a.id, toolName: a.toolName, requestedBy: a.requestedBy })),
        null,
        2
      )}`,
      `\nPlaybooks (${playbooks.length}):\n${JSON.stringify(
        playbooks.map((p) => ({
          id: p.id,
          name: p.name,
          enabled: p.enabled,
          metric: p.metric,
          operator: p.operator,
          threshold: p.threshold,
          actionType: p.actionType,
          jobAction: p.jobAction,
        })),
        null,
        2
      )}`,
      `\nRecent Jobs (${jobs.length}):\n${JSON.stringify(
        jobs.map((j) => ({ id: j.id, nodeId: j.nodeId, action: j.action, status: j.status, exitCode: j.exitCode })),
        null,
        2
      )}`,
      `\nRecent Audit Events (${recentAudit.length}):\n${JSON.stringify(
        recentAudit.map((e) => ({ ts: e.ts, action: e.action, status: e.status, actor: e.actor, detail: e.detail })),
        null,
        2
      )}`,
    ].join("\n");

    const interaction = await ai.interactions.create({
      model: DEFAULT_GEMINI_MODEL,
      system_instruction:
        "You are Runix Forge AI Governance Engine. Evaluate the live Android/Termux/Ubuntu fleet state strictly against the active governance policy and persistent memories. Be precise, cite exact node IDs and metrics, avoid hype, and output valid JSON matching the schema.",
      input,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: GOVERNANCE_SCHEMA,
      },
      store: false,
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || "{}") as {
      complianceScore?: number;
      riskLevel?: string;
      summary?: string;
      findings?: Array<{
        title: string;
        severity: "INFO" | "WARNING" | "CRITICAL";
        nodeId?: string;
        evidence: string;
        recommendation: string;
        suggestedJobAction?: string;
      }>;
      memoryCandidate?: { title: string; content: string; tags?: string[] };
    };

    const findings = Array.isArray(parsed.findings) ? parsed.findings : [];
    const complianceScore =
      typeof parsed.complianceScore === "number"
        ? Math.max(0, Math.min(100, Math.round(parsed.complianceScore)))
        : 80;
    const summary = parsed.summary || "Governance audit completed.";

    let savedMemoryId: string | null = null;
    if (policy.memoryAutoCapture && parsed.memoryCandidate?.title && parsed.memoryCandidate?.content) {
      const mem = createAiMemory({
        category: "governance",
        title: parsed.memoryCandidate.title,
        content: parsed.memoryCandidate.content,
        tags: Array.isArray(parsed.memoryCandidate.tags)
          ? parsed.memoryCandidate.tags
          : ["governance", "audit"],
        confidence: complianceScore / 100,
        source: "ai_governance",
      });
      savedMemoryId = mem.id;
    }

    const enqueuedJobs: string[] = [];
    if (policy.allowAutonomousJobEnqueue) {
      for (const f of findings) {
        if (f.severity === "CRITICAL" && f.suggestedJobAction && f.nodeId) {
          const safeAction = f.suggestedJobAction.replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 64);
          if (safeAction.length >= 2) {
            const job = enqueueAgentJob({
              nodeId: f.nodeId,
              action: safeAction,
              payload: { reason: f.title, source: "ai_governance" },
              source: "ai_governance",
            });
            enqueuedJobs.push(job.id);
          }
        }
      }
    }

    const diagnostic = saveAiDiagnostic({
      mode: "governance",
      nodeId: null,
      title: `Governance Audit (${parsed.riskLevel || "MODERATE"})`,
      summary,
      riskScore: 100 - complianceScore,
      modelUsed: DEFAULT_GEMINI_MODEL,
      memoryIdsUsed: memories.map((m) => m.id),
      savedMemoryId,
      details: {
        complianceScore,
        riskLevel: parsed.riskLevel || "MODERATE",
        findings,
        enqueuedJobs,
      },
    });

    recordAudit({
      actor: auth.actor,
      source: "ai_governance_api",
      action: "governance.audit",
      target: diagnostic.id,
      status: "ok",
      detail: `score=${complianceScore} risk=${parsed.riskLevel || "MODERATE"} findings=${findings.length}`,
    });

    return NextResponse.json(
      {
        ok: true,
        modelUsed: DEFAULT_GEMINI_MODEL,
        complianceScore,
        riskLevel: parsed.riskLevel || "MODERATE",
        summary,
        findings,
        memoryIdsUsed: memories.map((m) => m.id),
        savedMemoryId,
        enqueuedJobs,
        diagnostic,
      },
      { status: 200 }
    );
  } catch (err) {
    const info = classifyGeminiError(err);
    recordAudit({
      actor: auth.actor,
      source: "ai_governance_api",
      action: "governance.audit",
      target: "gemini",
      status: "error",
      detail: `${info.code}: ${info.message}`,
    });
    return NextResponse.json(
      { ok: false, error: info.message, code: info.code },
      { status: info.status }
    );
  }
}
