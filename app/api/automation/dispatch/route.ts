import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  CANONICAL_SCAFFOLDS,
  generateGreyMatrixStager,
  remediateScriptIdempotency,
  transpileRunitToSystemd,
  transpileSystemdToRunit,
  validateScriptRules,
} from "@/lib/forge-data";
import {
  AUTOMATION_ACTIONS,
  POSIX_EXIT_CODES,
  type AutomationAction,
} from "@/lib/android-automation";

import {
  MAX_PAYLOAD_BYTES,
  type StoredDispatchReceipt,
  checkRateLimit,
  dispatchOutboundCallback,
  getAuthMode,
  getLedgerStats,
  getStoredReceipt,
  listHistory,
  recordAudit,
  saveReceipt,
  upsertFleetNode,
  verifyWebhookAuth,
} from "@/lib/automation-store";
import {
  type DetectedHardwareSnapshot,
  buildCalibrationProfile,
  parseShellProbeOutput,
} from "@/lib/device-calibration";

type DispatchReceipt = StoredDispatchReceipt & {
  action: AutomationAction;
};

function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

function getRequestOrigin(req: NextRequest): string {
  const proto = req.headers.get("x-forwarded-proto") || "https";
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || "localhost:3000";
  return `${proto}://${host}`;
}

export async function GET(req: NextRequest) {
  const origin = getRequestOrigin(req);
  if (req.nextUrl.searchParams.get("history") === "1") {
    const rawLimit = Number(req.nextUrl.searchParams.get("limit") || "30");
    const history = listHistory(Number.isFinite(rawLimit) ? rawLimit : 30);
    return NextResponse.json(
      { ok: true, count: history.length, history },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  const stats = getLedgerStats();
  return NextResponse.json(
    {
      service: "runix-forge-android-automation-bridge",
      version: "2.4.0",
      endpoint: `${origin}/api/automation/dispatch`,
      exportEndpoint: `${origin}/api/automation/export`,
      nodesEndpoint: `${origin}/api/automation/nodes`,
      tailscaleEndpoint: `${origin}/api/automation/tailscale`,
      alertsEndpoint: `${origin}/api/automation/alerts`,
      jobsEndpoint: `${origin}/api/automation/jobs`,
      playbooksEndpoint: `${origin}/api/automation/playbooks`,
      tokensEndpoint: `${origin}/api/automation/tokens`,
      approvalsEndpoint: `${origin}/api/automation/approvals`,
      auditEndpoint: `${origin}/api/automation/audit`,
      backupEndpoint: `${origin}/api/automation/backup`,
      healthzEndpoint: `${origin}/api/healthz`,
      mcpEndpoint: `${origin}/api/mcp`,
      idempotencySupported: true,
      authMode: getAuthMode(),
      storageMode: stats.storageMode,
      ledgerEntries: stats.ledgerEntries,
      historyCount: stats.historyCount,
      nodesCount: stats.nodesCount,
      queuedJobsCount: stats.queuedJobsCount,
      activeTokensCount: stats.activeTokensCount,
      pendingApprovalsCount: stats.pendingApprovalsCount,
      maxPayloadBytes: MAX_PAYLOAD_BYTES,
      actions: AUTOMATION_ACTIONS.map((a) => ({
        id: a.id,
        label: a.label,
        description: a.description,
      })),
      exitCodes: POSIX_EXIT_CODES,
      exports: [
        "tasker_xml",
        "macrodroid_json",
        "termux_tasker_sh",
        "termux_widget_sh",
        "termux_agent_sh",
        "device_probe_sh",
        "adb_harness_sh",
        "shizuku_bridge_sh",
        "openapi_json",
        "tailscale_setup_sh",
        "tailscale_android_sh",
        "tailscale_acl_json",
        "tailscale_pty_bridge_sh",
        "mcp_config_json",
        "mcp_stdio_mjs",
        "twa_manifest_json",
        "kotlin_bridge_kt",
      ],
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  const rate = checkRateLimit(req);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        ok: false,
        status: "INVALID_REQUEST",
        exitCode: 75,
        summary: `Rate limit exceeded. Retry in ${rate.retryAfterSec}s.`,
      },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  let rawBody = "";
  try {
    rawBody = await req.text();
  } catch {
    return NextResponse.json(
      { ok: false, status: "INVALID_REQUEST", exitCode: 64, summary: "Unable to read request body." },
      { status: 400 }
    );
  }

  if (Buffer.byteLength(rawBody, "utf8") > MAX_PAYLOAD_BYTES) {
    return NextResponse.json(
      {
        ok: false,
        status: "INVALID_REQUEST",
        exitCode: 64,
        summary: `Payload exceeds maximum size of ${MAX_PAYLOAD_BYTES} bytes.`,
      },
      { status: 413 }
    );
  }

  const auth = verifyWebhookAuth(req, rawBody);
  if (!auth.allowed) {
    return NextResponse.json(
      {
        ok: false,
        status: "INVALID_REQUEST",
        exitCode: 77,
        authMode: auth.authMode,
        summary: auth.reason || "Unauthorized webhook dispatch.",
      },
      { status: 401 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, status: "INVALID_REQUEST", exitCode: 64, summary: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const rawAction = typeof body.action === "string" ? body.action.trim() : "";
  const validAction = AUTOMATION_ACTIONS.find((a) => a.id === rawAction);

  if (!validAction) {
    return NextResponse.json(
      {
        ok: false,
        status: "INVALID_REQUEST",
        exitCode: 64,
        summary: `Unsupported action '${rawAction}'. Valid actions: ${AUTOMATION_ACTIONS.map((a) => a.id).join(", ")}`,
      },
      { status: 400 }
    );
  }

  const action = validAction.id;
  const source =
    typeof body.source === "string" && body.source.trim()
      ? body.source.trim().slice(0, 64)
      : req.headers.get("x-runix-source")?.slice(0, 64) || "android_webhook";
  const callbackUrl =
    typeof body.callbackUrl === "string" && body.callbackUrl.trim()
      ? body.callbackUrl.trim().slice(0, 512)
      : "";
  const payload =
    body.payload && typeof body.payload === "object" && !Array.isArray(body.payload)
      ? (body.payload as Record<string, unknown>)
      : {};

  const providedKey =
    typeof body.idempotencyKey === "string" && body.idempotencyKey.trim()
      ? body.idempotencyKey.trim().slice(0, 128)
      : "";
  const ledgerKey = providedKey
    ? `${action}:${providedKey}`
    : `${action}:sha_${sha256Hex(JSON.stringify(payload)).slice(0, 24)}`;
  const effectiveKey = providedKey || ledgerKey.replace(`${action}:`, "");

  const existing = providedKey ? getStoredReceipt(ledgerKey) : null;
  if (existing) {
    return NextResponse.json(
      {
        ...existing,
        deduplicated: true,
        summary: `[DUPLICATE_NOOP] Returning cached receipt for key '${effectiveKey}'.`,
      },
      { status: existing.exitCode === 2 ? 422 : 200 }
    );
  }

  const timestamp = new Date().toISOString();
  let ok = true;
  let exitCode = 0;
  let status: DispatchReceipt["status"] = "COMPLETED";
  let summary = "";
  let result: Record<string, unknown> = {};
  let taskerVars: Record<string, string | number | boolean> = {};

  switch (action) {
    case "health_probe": {
      const device = typeof payload.device === "string" ? payload.device : "android-node";
      ok = true;
      exitCode = 0;
      summary = `Runix Forge automation bridge ready for ${device}.`;
      result = {
        bridge: "online",
        runtime: "node-next-api",
        device,
        ledgerEntries: getLedgerStats().ledgerEntries,
        scaffoldsCount: CANONICAL_SCAFFOLDS.length,
        invariants: ["f(f(x))=f(x)", "zero-container", "termux-prefix-aware"],
      };
      taskerVars = {
        runix_ok: true,
        runix_exit: 0,
        runix_scaffolds: CANONICAL_SCAFFOLDS.length,
        runix_device: device,
      };
      break;
    }

    case "calibrate_device": {
      const probeText = typeof payload.probeText === "string" ? payload.probeText : "";
      const parsed = probeText ? parseShellProbeOutput(probeText) : {};

      const strOrNull = (val: unknown, max = 120): string | null =>
        typeof val === "string" && val.trim() ? val.trim().slice(0, max) : null;
      const numOrNull = (val: unknown, min: number, max: number): number | null =>
        typeof val === "number" && Number.isFinite(val) ? Math.min(max, Math.max(min, val)) : null;

      const hardware: DetectedHardwareSnapshot = {
        source: probeText ? "shell_probe" : "browser_probe",
        detectedAt: timestamp,
        deviceModel: strOrNull(payload.model) ?? parsed.deviceModel ?? null,
        manufacturer: strOrNull(payload.manufacturer) ?? parsed.manufacturer ?? null,
        deviceCodename: strOrNull(payload.deviceCodename) ?? parsed.deviceCodename ?? null,
        platform:
          payload.platform === "termux_arm64" ||
          payload.platform === "android_adb" ||
          payload.platform === "ubuntu_x86_64"
            ? payload.platform
            : parsed.platform || "termux_arm64",
        osName: strOrNull(payload.osName, 40) ?? parsed.osName ?? "Android",
        osVersion: strOrNull(payload.androidVersion, 24) ?? parsed.osVersion ?? null,
        architecture: strOrNull(payload.arch, 24) ?? parsed.architecture ?? "aarch64",
        bitness: strOrNull(payload.bitness, 8) ?? null,
        cpuCores: numOrNull(payload.cores, 1, 256) ?? parsed.cpuCores ?? null,
        ramGb: numOrNull(payload.ramGb, 0.5, 1024) ?? parsed.ramGb ?? null,
        gpuRenderer: strOrNull(payload.gpu, 120) ?? null,
        gpuVendor: null,
        screenInfo: null,
        touchPoints: null,
        socOrHardware: strOrNull(payload.soc, 80) ?? parsed.socOrHardware ?? null,
        androidSdk: numOrNull(payload.sdk, 16, 45) ?? parsed.androidSdk ?? null,
        securityPatch: strOrNull(payload.securityPatch, 32) ?? parsed.securityPatch ?? null,
        firmwareBuildId: strOrNull(payload.buildId, 120) ?? parsed.firmwareBuildId ?? null,
        kernelVersion: strOrNull(payload.kernel, 80) ?? parsed.kernelVersion ?? null,
        bootloaderLocked:
          typeof payload.bootloaderLocked === "boolean"
            ? payload.bootloaderLocked
            : parsed.bootloaderLocked ?? null,
        batteryPercent: numOrNull(payload.batteryPercent, 0, 100) ?? parsed.batteryPercent ?? null,
        batteryCharging:
          typeof payload.batteryCharging === "boolean"
            ? payload.batteryCharging
            : parsed.batteryCharging ?? null,
        thermalC: numOrNull(payload.thermalC, -10, 120) ?? parsed.thermalC ?? null,
        networkType: strOrNull(payload.networkType, 32) ?? null,
        saveData: typeof payload.saveData === "boolean" ? payload.saveData : null,
        isStandalonePwa: false,
      };

      const calibration = buildCalibrationProfile(hardware);

      let registeredNodeId: string | null = null;
      if (payload.autoRegister === true) {
        const rawNodeId =
          strOrNull(payload.nodeId, 64) ||
          hardware.deviceCodename ||
          hardware.deviceModel ||
          `${hardware.platform}-node`;
        const safeNodeId = rawNodeId.replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 64) || "calibrated-node";
        upsertFleetNode({
          id: safeNodeId,
          name:
            [hardware.manufacturer, hardware.deviceModel].filter(Boolean).join(" ") ||
            safeNodeId,
          platform: hardware.platform,
          arch: hardware.architecture,
          batteryPercent: hardware.batteryPercent,
          thermalC: hardware.thermalC,
          wakeLock: calibration.wakeLockPolicy !== "not_required",
          wireguardHandshakeSec: null,
          lastSource: source,
          lastSeen: timestamp,
        });
        registeredNodeId = safeNodeId;
      }

      ok = true;
      exitCode = 0;
      summary = `Calibrated ${hardware.deviceModel || hardware.architecture} -> ${calibration.profileLabel} (mask ${calibration.cpuAffinityMask}, ${calibration.workerThreads} threads, ${calibration.sqliteMmapMb}MB MMAP).`;
      result = {
        hardware,
        calibration,
        ...(registeredNodeId ? { registeredNodeId } : {}),
      };
      taskerVars = {
        runix_ok: true,
        runix_exit: 0,
        runix_profile: calibration.profileId,
        runix_cpu_mask: calibration.cpuAffinityMask,
        runix_threads: calibration.workerThreads,
        runix_mmap_mb: calibration.sqliteMmapMb,
        runix_thermal_ceiling: calibration.thermalCriticalC,
        runix_mtu: calibration.wireguardMtu,
      };
      break;
    }

    case "validate_script": {
      const code = typeof payload.code === "string" ? payload.code : "";
      const filename =
        typeof payload.filename === "string" && payload.filename.trim()
          ? payload.filename.trim().slice(0, 120)
          : "automation_script.sh";

      if (!code.trim()) {
        return NextResponse.json(
          {
            ok: false,
            status: "INVALID_REQUEST",
            exitCode: 64,
            summary: "payload.code string is required for validate_script.",
          },
          { status: 400 }
        );
      }

      const rules = validateScriptRules(code, filename);
      const passed = rules.filter((r) => r.passed).length;
      const criticalFails = rules.filter((r) => !r.passed && r.severity === "critical").length;
      const warnings = rules.filter((r) => !r.passed && r.severity === "warning").length;

      ok = criticalFails === 0;
      exitCode = criticalFails > 0 ? 2 : 0;
      status = criticalFails > 0 ? "INVARIANT_FAILED" : "COMPLETED";
      summary =
        criticalFails > 0
          ? `${criticalFails} critical invariant violation(s) found (${passed}/${rules.length} passed).`
          : `All critical invariants passed (${passed}/${rules.length}, ${warnings} warning(s)).`;
      result = {
        filename,
        passedCount: passed,
        totalRules: rules.length,
        criticalFails,
        warnings,
        rules,
      };
      taskerVars = {
        runix_ok: ok,
        runix_exit: exitCode,
        runix_passed: passed,
        runix_critical_fails: criticalFails,
      };
      break;
    }

    case "remediate_script": {
      const code = typeof payload.code === "string" ? payload.code : "";
      const filename =
        typeof payload.filename === "string" && payload.filename.trim()
          ? payload.filename.trim().slice(0, 120)
          : "script.sh";

      if (!code.trim()) {
        return NextResponse.json(
          {
            ok: false,
            status: "INVALID_REQUEST",
            exitCode: 64,
            summary: "payload.code string is required for remediate_script.",
          },
          { status: 400 }
        );
      }

      const remediation = remediateScriptIdempotency(code, filename);
      summary = `Applied ${remediation.changesApplied.length} idempotency remediation patch(es).`;
      result = {
        filename,
        patchesCount: remediation.changesApplied.length,
        changesApplied: remediation.changesApplied,
        remediatedCode: remediation.remediatedCode,
      };
      taskerVars = {
        runix_ok: true,
        runix_exit: 0,
        runix_patches: remediation.changesApplied.length,
      };
      break;
    }

    case "transpile_unit": {
      const code = typeof payload.code === "string" ? payload.code : "";
      const daemonName =
        typeof payload.daemonName === "string" && payload.daemonName.trim()
          ? payload.daemonName.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "runix-worker"
          : "runix-worker";
      const direction =
        payload.direction === "runit_to_systemd" ? "runit_to_systemd" : "systemd_to_runit";

      if (!code.trim()) {
        return NextResponse.json(
          {
            ok: false,
            status: "INVALID_REQUEST",
            exitCode: 64,
            summary: "payload.code string is required for transpile_unit.",
          },
          { status: 400 }
        );
      }

      const transpiled =
        direction === "runit_to_systemd"
          ? transpileRunitToSystemd(code, daemonName)
          : transpileSystemdToRunit(code, daemonName);

      summary = `Transpiled ${daemonName} to ${transpiled.targetInit} (${transpiled.normalizedPathsCount} paths normalized).`;
      result = {
        daemonName,
        direction,
        ...transpiled,
      };
      taskerVars = {
        runix_ok: true,
        runix_exit: 0,
        runix_target_init: transpiled.targetInit,
        runix_paths_normalized: transpiled.normalizedPathsCount,
      };
      break;
    }

    case "stage_quarantine": {
      const code = typeof payload.code === "string" ? payload.code : "";
      const taskId =
        typeof payload.taskId === "string" && payload.taskId.trim()
          ? payload.taskId.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "ANDROID_TASK"
          : "ANDROID_TASK";
      const targetPath =
        typeof payload.targetPath === "string" && payload.targetPath.trim()
          ? payload.targetPath.trim().slice(0, 180)
          : "$HOME/.yggdrasil/bin/auto_worker.sh";

      if (!code.trim()) {
        return NextResponse.json(
          {
            ok: false,
            status: "INVALID_REQUEST",
            exitCode: 64,
            summary: "payload.code string is required for stage_quarantine.",
          },
          { status: 400 }
        );
      }

      const stagerScript = generateGreyMatrixStager(code, targetPath, taskId);
      summary = `Packaged Grey_Matrix quarantine stager for ${targetPath}.`;
      result = {
        taskId,
        targetPath,
        payloadSha256: sha256Hex(code),
        stagerScript,
      };
      taskerVars = {
        runix_ok: true,
        runix_exit: 0,
        runix_task_id: taskId,
      };
      break;
    }

    case "list_scaffolds": {
      const filter =
        typeof payload.targetFilter === "string"
          ? payload.targetFilter.toLowerCase()
          : "all";
      const items = CANONICAL_SCAFFOLDS.filter((s) => {
        if (filter === "all" || !filter) return true;
        return (
          s.target.toLowerCase().includes(filter) ||
          s.category.toLowerCase().includes(filter) ||
          s.language.toLowerCase().includes(filter)
        );
      }).map((s) => ({
        id: s.id,
        title: s.title,
        target: s.target,
        category: s.category,
        filename: s.filename,
        language: s.language,
      }));

      summary = `Listed ${items.length} canonical scaffold(s) (filter: ${filter}).`;
      result = {
        filter,
        count: items.length,
        scaffolds: items,
      };
      taskerVars = {
        runix_ok: true,
        runix_exit: 0,
        runix_scaffold_count: items.length,
      };
      break;
    }
  }

  const digest = sha256Hex(JSON.stringify({ action, effectiveKey, result }));
  const receipt: DispatchReceipt = {
    ok,
    action,
    status,
    exitCode,
    idempotencyKey: effectiveKey,
    deduplicated: false,
    source,
    digest,
    timestamp,
    summary,
    taskerVars,
    result,
  };

  if (callbackUrl) {
    receipt.callbackStatus = await dispatchOutboundCallback(callbackUrl, receipt);
  }

  saveReceipt(providedKey ? ledgerKey : null, receipt);
  recordAudit({
    actor: auth.actor,
    source,
    action: `dispatch.${action}`,
    target: effectiveKey,
    status: ok ? "ok" : "error",
    detail: summary,
  });

  return NextResponse.json(receipt, { status: exitCode === 2 ? 422 : 200 });
}
