import crypto from "node:crypto";
import {
  CANONICAL_SCAFFOLDS,
  generateGreyMatrixStager,
  remediateScriptIdempotency,
  transpileRunitToSystemd,
  transpileSystemdToRunit,
  validateScriptRules,
} from "@/lib/forge-data";
import {
  buildAdbBroadcastCommand,
  buildAdbStartCommand,
  buildAndroidIntentUri,
  buildDeepLinkUrl,
  generateOpenApiSpec,
} from "@/lib/android-automation";
import {
  type AuthResult,
  createAiMemory,
  createApprovalRequest,
  enqueueAgentJob,
  evaluateAllPlaybooks,
  getAiGovernancePolicy,
  getLedgerStats,
  listAgentJobs,
  listAiDiagnostics,
  listAlertRules,
  listAuditLogs,
  listFleetNodes,
  recordAudit,
  searchAiMemories,
  upsertFleetNode,
} from "@/lib/automation-store";
import type { AiMemoryCategory } from "@/lib/ai-memory-types";
import { MUTATING_MCP_TOOLS, type AgentJobStatus } from "@/lib/automation-types";
import {
  type DetectedHardwareSnapshot,
  buildCalibrationProfile,
  parseShellProbeOutput,
} from "@/lib/device-calibration";
import {
  buildTailscaleServeCommands,
  generateTailscaleAclPolicy,
} from "@/lib/tailscale";
import {
  MCP_PROMPTS,
  MCP_PROTOCOL_VERSION,
  MCP_RESOURCES,
  MCP_SERVER_INFO,
  MCP_TOOLS,
  generateMcpClientConfigs,
} from "@/lib/mcp-shared";

export {
  MCP_PROMPTS,
  MCP_PROTOCOL_VERSION,
  MCP_RESOURCES,
  MCP_SERVER_INFO,
  MCP_TOOLS,
  generateMcpClientConfigs,
};

export type {
  McpToolDefinition,
  McpResourceDefinition,
  McpPromptDefinition,
} from "@/lib/mcp-shared";

function toolTextResult(data: unknown, isError = false) {
  return {
    content: [
      {
        type: "text",
        text: typeof data === "string" ? data : JSON.stringify(data, null, 2),
      },
    ],
    isError,
  };
}

export function executeMcpTool(
  name: string,
  args: Record<string, unknown>,
  origin: string
) {
  switch (name) {
    case "runix_health_probe": {
      const stats = getLedgerStats();
      const device = typeof args.device === "string" ? args.device.slice(0, 80) : "mcp-client";
      return toolTextResult({
        ok: true,
        bridge: "online",
        device,
        protocolVersion: MCP_PROTOCOL_VERSION,
        ...stats,
        scaffoldsCount: CANONICAL_SCAFFOLDS.length,
        invariants: ["f(f(x))=f(x)", "zero-container", "termux-prefix-aware"],
      });
    }

    case "runix_calibrate_device": {
      const probeText = typeof args.probeText === "string" ? args.probeText : "";
      if (!probeText.trim()) {
        return toolTextResult("probeText is required.", true);
      }
      const parsed = parseShellProbeOutput(probeText);
      const now = new Date().toISOString();
      const hardware: DetectedHardwareSnapshot = {
        source: "shell_probe",
        detectedAt: now,
        deviceModel: parsed.deviceModel ?? null,
        manufacturer: parsed.manufacturer ?? null,
        deviceCodename: parsed.deviceCodename ?? null,
        platform: parsed.platform || "termux_arm64",
        osName: parsed.osName ?? "Android",
        osVersion: parsed.osVersion ?? null,
        architecture: parsed.architecture ?? "aarch64",
        bitness: null,
        cpuCores: parsed.cpuCores ?? null,
        ramGb: parsed.ramGb ?? null,
        gpuRenderer: null,
        gpuVendor: null,
        screenInfo: null,
        touchPoints: null,
        socOrHardware: parsed.socOrHardware ?? null,
        androidSdk: parsed.androidSdk ?? null,
        securityPatch: parsed.securityPatch ?? null,
        firmwareBuildId: parsed.firmwareBuildId ?? null,
        kernelVersion: parsed.kernelVersion ?? null,
        bootloaderLocked: parsed.bootloaderLocked ?? null,
        batteryPercent: parsed.batteryPercent ?? null,
        batteryCharging: parsed.batteryCharging ?? null,
        thermalC: parsed.thermalC ?? null,
        networkType: null,
        saveData: null,
        isStandalonePwa: false,
      };
      const calibration = buildCalibrationProfile(hardware);
      let registeredNodeId: string | null = null;
      if (args.autoRegister === true) {
        const rawId =
          (typeof args.nodeId === "string" && args.nodeId.trim()) ||
          hardware.deviceCodename ||
          hardware.deviceModel ||
          "mcp-device";
        registeredNodeId = rawId.replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 64) || "mcp-device";
        upsertFleetNode({
          id: registeredNodeId,
          name:
            [hardware.manufacturer, hardware.deviceModel].filter(Boolean).join(" ") ||
            registeredNodeId,
          platform: hardware.platform,
          arch: hardware.architecture,
          batteryPercent: hardware.batteryPercent,
          thermalC: hardware.thermalC,
          wakeLock: calibration.wakeLockPolicy !== "not_required",
          wireguardHandshakeSec: null,
          lastSource: "mcp",
          lastSeen: now,
        });
      }
      return toolTextResult({ hardware, calibration, registeredNodeId });
    }

    case "runix_validate_script": {
      const code = typeof args.code === "string" ? args.code : "";
      const filename =
        typeof args.filename === "string" && args.filename.trim()
          ? args.filename.trim().slice(0, 120)
          : "mcp_script.sh";
      if (!code.trim()) return toolTextResult("code is required.", true);
      const rules = validateScriptRules(code, filename);
      const criticalFails = rules.filter((r) => !r.passed && r.severity === "critical").length;
      const passed = rules.filter((r) => r.passed).length;
      return toolTextResult(
        {
          ok: criticalFails === 0,
          exitCode: criticalFails > 0 ? 2 : 0,
          passedCount: passed,
          totalRules: rules.length,
          criticalFails,
          rules,
        },
        criticalFails > 0
      );
    }

    case "runix_remediate_script": {
      const code = typeof args.code === "string" ? args.code : "";
      const filename =
        typeof args.filename === "string" && args.filename.trim()
          ? args.filename.trim().slice(0, 120)
          : "script.sh";
      if (!code.trim()) return toolTextResult("code is required.", true);
      return toolTextResult(remediateScriptIdempotency(code, filename));
    }

    case "runix_transpile_unit": {
      const code = typeof args.code === "string" ? args.code : "";
      const daemonName =
        typeof args.daemonName === "string" && args.daemonName.trim()
          ? args.daemonName.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "runix-worker"
          : "runix-worker";
      const direction =
        args.direction === "runit_to_systemd" ? "runit_to_systemd" : "systemd_to_runit";
      if (!code.trim()) return toolTextResult("code is required.", true);
      return toolTextResult(
        direction === "runit_to_systemd"
          ? transpileRunitToSystemd(code, daemonName)
          : transpileSystemdToRunit(code, daemonName)
      );
    }

    case "runix_stage_quarantine": {
      const code = typeof args.code === "string" ? args.code : "";
      const targetPath =
        typeof args.targetPath === "string" && args.targetPath.trim()
          ? args.targetPath.trim().slice(0, 180)
          : "$HOME/.yggdrasil/bin/auto_worker.sh";
      const taskId =
        typeof args.taskId === "string" && args.taskId.trim()
          ? args.taskId.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "MCP_TASK"
          : "MCP_TASK";
      if (!code.trim()) return toolTextResult("code is required.", true);
      return toolTextResult({
        taskId,
        targetPath,
        payloadSha256: crypto.createHash("sha256").update(code, "utf8").digest("hex"),
        stagerScript: generateGreyMatrixStager(code, targetPath, taskId),
      });
    }

    case "runix_list_scaffolds": {
      const filter =
        typeof args.targetFilter === "string" ? args.targetFilter.toLowerCase() : "all";
      const items = CANONICAL_SCAFFOLDS.filter((s) => {
        if (!filter || filter === "all") return true;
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
      return toolTextResult({ count: items.length, scaffolds: items });
    }

    case "runix_fleet_status": {
      const nodes = listFleetNodes();
      const alerts = listAlertRules();
      const activeAlerts = evaluateFleetAlerts(nodes, alerts);
      return toolTextResult({
        nodesCount: nodes.length,
        tailnetNodes: nodes.filter((n) => Boolean(n.tailscaleIp)).length,
        nodes,
        alertRules: alerts,
        activeAlerts,
      });
    }

    case "runix_tailscale_topology": {
      const nodes = listFleetNodes().filter((n) => Boolean(n.tailscaleIp));
      const host =
        typeof args.magicDnsHost === "string" && args.magicDnsHost.trim()
          ? args.magicDnsHost.trim()
          : "runix-hub.tailnet-name.ts.net";
      const port = typeof args.port === "number" && Number.isFinite(args.port) ? args.port : 3000;
      return toolTextResult({
        tailnetPeers: nodes,
        commands: buildTailscaleServeCommands(port, 7681, host),
        aclPolicy: JSON.parse(generateTailscaleAclPolicy()),
      });
    }

    case "runix_android_intent": {
      const tab = typeof args.tab === "string" && args.tab.trim() ? args.tab.trim() : "automation";
      const action =
        typeof args.action === "string" && args.action.trim() ? args.action.trim() : undefined;
      const pkg =
        typeof args.packageName === "string" && args.packageName.trim()
          ? args.packageName.trim()
          : "com.android.chrome";
      return toolTextResult({
        deepLink: buildDeepLinkUrl(origin, tab, action, "mcp"),
        intentUri: buildAndroidIntentUri(origin, tab, action, pkg),
        adbStart: buildAdbStartCommand(origin, tab, action),
        adbBroadcast: buildAdbBroadcastCommand("com.runixforge.action.DISPATCH", "health_probe", "mcp-001"),
      });
    }

    case "runix_enqueue_job": {
      const action = typeof args.action === "string" ? args.action.trim() : "";
      if (!action || !/^[a-zA-Z0-9._-]{2,64}$/.test(action)) {
        return toolTextResult("A valid alphanumeric 'action' is required.", true);
      }
      const nodeId = typeof args.nodeId === "string" && args.nodeId.trim() ? args.nodeId.trim() : "*";
      const payload =
        args.payload && typeof args.payload === "object" && !Array.isArray(args.payload)
          ? (args.payload as Record<string, unknown>)
          : {};
      const job = enqueueAgentJob({ nodeId, action, payload, source: "mcp_tool" });
      return toolTextResult({ ok: true, job });
    }

    case "runix_list_jobs": {
      const nodeId =
        typeof args.nodeId === "string" && args.nodeId.trim() ? args.nodeId.trim() : undefined;
      const status =
        typeof args.status === "string" && args.status.trim()
          ? (args.status.trim() as AgentJobStatus)
          : undefined;
      const jobs = listAgentJobs({ nodeId, status, limit: 50 });
      return toolTextResult({ count: jobs.length, jobs });
    }

    case "runix_evaluate_playbooks": {
      const events = evaluateAllPlaybooks();
      return toolTextResult({ triggeredCount: events.length, events });
    }

    case "runix_audit_log": {
      const limit =
        typeof args.limit === "number" && Number.isFinite(args.limit)
          ? Math.max(1, Math.min(100, Math.round(args.limit)))
          : 25;
      const logs = listAuditLogs(limit);
      return toolTextResult({ count: logs.length, logs });
    }

    case "runix_memory_search": {
      const query = typeof args.query === "string" ? args.query.trim() : "";
      if (!query) return toolTextResult("query is required.", true);
      const nodeId = typeof args.nodeId === "string" && args.nodeId.trim() ? args.nodeId.trim() : null;
      const limit =
        typeof args.limit === "number" && Number.isFinite(args.limit)
          ? Math.max(1, Math.min(20, Math.round(args.limit)))
          : 6;
      const memories = searchAiMemories(query, { nodeId, limit });
      return toolTextResult({ count: memories.length, memories });
    }

    case "runix_memory_save": {
      const title = typeof args.title === "string" ? args.title.trim() : "";
      const content = typeof args.content === "string" ? args.content.trim() : "";
      if (!title || !content) return toolTextResult("title and content are required.", true);
      const validCategories: AiMemoryCategory[] = [
        "calibration",
        "troubleshooting",
        "governance",
        "incident",
        "preference",
        "hardware_baseline",
      ];
      const category = validCategories.includes(args.category as AiMemoryCategory)
        ? (args.category as AiMemoryCategory)
        : "troubleshooting";
      const saved = createAiMemory({
        category,
        title,
        content,
        nodeId: typeof args.nodeId === "string" && args.nodeId.trim() ? args.nodeId.trim() : null,
        tags: Array.isArray(args.tags)
          ? args.tags.filter((t): t is string => typeof t === "string")
          : [],
        source: "mcp",
      });
      return toolTextResult({ ok: true, memory: saved });
    }

    case "runix_governance_status": {
      const policy = getAiGovernancePolicy();
      const stats = getLedgerStats();
      const latest = listAiDiagnostics("governance", 3);
      return toolTextResult({ policy, stats, latestDiagnostics: latest });
    }

    default:
      return toolTextResult(`Unknown MCP tool '${name}'.`, true);
  }
}

export function readMcpResource(uri: string, origin: string): {
  contents: Array<{ uri: string; mimeType: string; text: string }>;
} | null {
  switch (uri) {
    case "runix://scaffolds":
      return {
        contents: [
          {
            uri,
            mimeType: "application/json",
            text: JSON.stringify(
              CANONICAL_SCAFFOLDS.map((s) => ({
                id: s.id,
                title: s.title,
                target: s.target,
                category: s.category,
                filename: s.filename,
                language: s.language,
              })),
              null,
              2
            ),
          },
        ],
      };
    case "runix://fleet":
      return {
        contents: [
          {
            uri,
            mimeType: "application/json",
            text: JSON.stringify(
              {
                nodes: listFleetNodes(),
                alertRules: listAlertRules(),
              },
              null,
              2
            ),
          },
        ],
      };
    case "runix://tailscale/policy":
      return {
        contents: [
          {
            uri,
            mimeType: "application/json",
            text: generateTailscaleAclPolicy(),
          },
        ],
      };
    case "runix://automation/openapi":
      return {
        contents: [
          {
            uri,
            mimeType: "application/json",
            text: generateOpenApiSpec(origin),
          },
        ],
      };
    case "runix://system/invariants":
      return {
        contents: [
          {
            uri,
            mimeType: "text/plain",
            text: [
              "Runix Forge Constitutional Invariants:",
              "1. Strict Idempotency: f(f(x)) = f(x) — no blind appends or unsafe partial writes.",
              "2. Zero-Container Mandate: native POSIX / Termux ARM64 execution (no Docker/PRoot).",
              "3. Termux Prefix Hygiene: always reference $PREFIX and $HOME instead of hardcoded /usr/bin.",
              "4. Wake-Lock & Signal Safety: trap EXIT/SIGINT/SIGTERM to release termux-wake-lock.",
              "5. Thermal Protection: default mobile ceiling <= 44.0°C (Knox safe zone).",
              "6. Tailnet-First Exposure: bind PTY/admin bridges strictly to 100.64.0.0/10 or Tailscale Serve.",
            ].join("\n"),
          },
        ],
      };
    default:
      return null;
  }
}

export function getMcpPrompt(name: string, args: Record<string, unknown>) {
  switch (name) {
    case "calibrate-android-node":
      return {
        description: "Calibrate an Android node using Runix Forge hardware telemetry.",
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: `Call runix_calibrate_device with the probe text below, summarize firmware warnings, and output the recommended CPU affinity mask, SQLite MMAP size, and thermal ceiling.\n\n${String(args.probeText || "")}`,
            },
          },
        ],
      };
    case "audit-termux-script":
      return {
        description: "Validate and remediate a Termux POSIX script.",
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: `Run runix_validate_script on this script. If any critical invariant fails, run runix_remediate_script and summarize every applied patch.\n\n${String(args.code || "")}`,
            },
          },
        ],
      };
    case "wire-tailscale-mcp":
      return {
        description: "Connect an Android device and MCP client over Tailscale.",
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: `Use runix_tailscale_topology and runix_android_intent for host '${String(args.tailnetHost || "runix-hub.tailnet-name.ts.net")}' and produce a concise checklist for Tailscale Serve, Termux Agent heartbeats, and MCP client registration.`,
            },
          },
        ],
      };
    default:
      return null;
  }
}

export function evaluateFleetAlerts(
  nodes: ReturnType<typeof listFleetNodes>,
  rules: ReturnType<typeof listAlertRules>
) {
  const alerts: Array<{
    nodeId: string;
    nodeName: string;
    kind: "thermal" | "battery" | "offline";
    severity: "critical" | "warning";
    message: string;
  }> = [];

  const now = Date.now();
  for (const node of nodes) {
    if (node.thermalC !== null && node.thermalC >= rules.thermalWarningC) {
      alerts.push({
        nodeId: node.id,
        nodeName: node.name,
        kind: "thermal",
        severity: node.thermalC >= rules.thermalCriticalC ? "critical" : "warning",
        message: `${node.name} at ${node.thermalC.toFixed(1)}°C (threshold ${rules.thermalWarningC}°C).`,
      });
    }
    if (
      node.batteryPercent !== null &&
      node.platform !== "ubuntu_x86_64" &&
      node.batteryPercent <= rules.batteryLowPercent
    ) {
      alerts.push({
        nodeId: node.id,
        nodeName: node.name,
        kind: "battery",
        severity: node.batteryPercent <= 10 ? "critical" : "warning",
        message: `${node.name} battery low at ${node.batteryPercent}%.`,
      });
    }
    const lastSeenMs = Date.parse(node.lastSeen);
    if (
      Number.isFinite(lastSeenMs) &&
      now - lastSeenMs > rules.offlineTimeoutSec * 1000 &&
      node.lastSource !== "baseline_profile"
    ) {
      alerts.push({
        nodeId: node.id,
        nodeName: node.name,
        kind: "offline",
        severity: "warning",
        message: `${node.name} missed heartbeat (${Math.round((now - lastSeenMs) / 1000)}s ago).`,
      });
    }
  }
  return alerts;
}



export function generateMcpStdioBridgeScript(baseUrl: string): string {
  const safeBase = (baseUrl || "http://127.0.0.1:3000").trim().replace(/\/+$/, "");
  return `#!/usr/bin/env node
/**
 * Runix Forge MCP Stdio <-> HTTP/Tailscale Bridge
 * Proxies newline-delimited JSON-RPC 2.0 MCP frames on stdin/stdout to your
 * private Runix Forge /api/mcp endpoint (works over Tailscale MagicDNS HTTPS).
 *
 * Usage:
 *   RUNIX_MCP_URL="${safeBase}/api/mcp" \\
 *   RUNIX_AUTOMATION_TOKEN="<optional>" \\
 *   node runix_mcp_stdio_bridge.mjs
 */
import readline from "node:readline";

const MCP_URL = (process.env.RUNIX_MCP_URL || "${safeBase}/api/mcp").replace(/\\/+$/, "");
const TOKEN = (process.env.RUNIX_AUTOMATION_TOKEN || "").trim();

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });

rl.on("line", async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const res = await fetch(MCP_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "X-Runix-Source": "mcp_stdio_bridge",
        ...(TOKEN ? { Authorization: \`Bearer \${TOKEN}\` } : {}),
      },
      body: trimmed,
    });
    if (res.status === 202 || res.status === 204) return;
    const text = await res.text();
    if (text.trim()) {
      process.stdout.write(text.trim() + "\\n");
    }
  } catch (err) {
    process.stderr.write(\`[runix-mcp-bridge] error: \${err instanceof Error ? err.message : String(err)}\\n\`);
  }
});
`;
}

export interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

export function handleMcpJsonRpc(
  reqBody: JsonRpcRequest,
  origin: string,
  auth?: Pick<AuthResult, "actor" | "role" | "allowedTools">
): { status: number; payload: Record<string, unknown> | null } {
  const hasId = reqBody.id !== undefined && reqBody.id !== null;
  const id = hasId ? reqBody.id : null;
  const method = typeof reqBody.method === "string" ? reqBody.method : "";
  const params =
    reqBody.params && typeof reqBody.params === "object" && !Array.isArray(reqBody.params)
      ? reqBody.params
      : {};

  if (reqBody.jsonrpc !== "2.0" || !method) {
    return {
      status: 400,
      payload: {
        jsonrpc: "2.0",
        id,
        error: { code: -32600, message: "Invalid JSON-RPC 2.0 request." },
      },
    };
  }

  switch (method) {
    case "initialize":
      return {
        status: 200,
        payload: {
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion: MCP_PROTOCOL_VERSION,
            capabilities: {
              tools: { listChanged: false },
              resources: { subscribe: false, listChanged: false },
              prompts: { listChanged: false },
            },
            serverInfo: MCP_SERVER_INFO,
          },
        },
      };

    case "notifications/initialized":
    case "notifications/cancelled":
      return { status: 202, payload: null };

    case "ping":
      return { status: 200, payload: { jsonrpc: "2.0", id, result: {} } };

    case "tools/list": {
      const allowed = auth?.allowedTools;
      const visibleTools =
        Array.isArray(allowed) && allowed.length > 0
          ? MCP_TOOLS.filter((t) => allowed.includes(t.name))
          : MCP_TOOLS;
      return {
        status: 200,
        payload: { jsonrpc: "2.0", id, result: { tools: visibleTools } },
      };
    }

    case "tools/call": {
      const toolName = typeof params.name === "string" ? params.name : "";
      const toolArgs =
        params.arguments && typeof params.arguments === "object" && !Array.isArray(params.arguments)
          ? (params.arguments as Record<string, unknown>)
          : {};
      if (!toolName) {
        return {
          status: 400,
          payload: {
            jsonrpc: "2.0",
            id,
            error: { code: -32602, message: "Missing params.name for tools/call." },
          },
        };
      }

      if (
        Array.isArray(auth?.allowedTools) &&
        auth.allowedTools.length > 0 &&
        !auth.allowedTools.includes(toolName)
      ) {
        recordAudit({
          actor: auth.actor || "mcp_client",
          source: "mcp",
          action: `mcp.denied.${toolName}`,
          target: toolName,
          status: "denied",
          detail: "Blocked by scoped token tool allowlist.",
        });
        return {
          status: 403,
          payload: {
            jsonrpc: "2.0",
            id,
            error: {
              code: -32003,
              message: `Tool '${toolName}' is not allowlisted for this scoped token.`,
            },
          },
        };
      }

      const isMutating = (MUTATING_MCP_TOOLS as readonly string[]).includes(toolName);
      const requireApproval =
        toolArgs.requireApproval === true ||
        (isMutating && auth?.role === "mcp_client");
      if (requireApproval) {
        const cleanArgs = { ...toolArgs };
        delete cleanArgs.requireApproval;
        const approval = createApprovalRequest({
          toolName,
          arguments: cleanArgs,
          requestedBy: auth?.actor || "mcp_client",
        });
        recordAudit({
          actor: auth?.actor || "mcp_client",
          source: "mcp",
          action: `mcp.approval_queued.${toolName}`,
          target: approval.id,
          status: "ok",
          detail: "Queued for operator approval before execution.",
        });
        return {
          status: 200,
          payload: {
            jsonrpc: "2.0",
            id,
            result: toolTextResult({
              ok: true,
              status: "pending_approval",
              approvalId: approval.id,
              toolName,
              message: "Mutating MCP tool call staged in the Approvals Queue for operator review.",
            }),
          },
        };
      }

      const toolResult = executeMcpTool(toolName, toolArgs, origin);
      recordAudit({
        actor: auth?.actor || "mcp_client",
        source: "mcp",
        action: `mcp.call.${toolName}`,
        target: toolName,
        status: toolResult.isError ? "error" : "ok",
        detail: `Executed via JSON-RPC (${auth?.role || "unknown"}).`,
      });
      return {
        status: 200,
        payload: {
          jsonrpc: "2.0",
          id,
          result: toolResult,
        },
      };
    }

    case "resources/list":
      return {
        status: 200,
        payload: { jsonrpc: "2.0", id, result: { resources: MCP_RESOURCES } },
      };

    case "resources/read": {
      const uri = typeof params.uri === "string" ? params.uri : "";
      const res = readMcpResource(uri, origin);
      if (!res) {
        return {
          status: 404,
          payload: {
            jsonrpc: "2.0",
            id,
            error: { code: -32002, message: `Resource not found: ${uri}` },
          },
        };
      }
      return { status: 200, payload: { jsonrpc: "2.0", id, result: res } };
    }

    case "prompts/list":
      return {
        status: 200,
        payload: { jsonrpc: "2.0", id, result: { prompts: MCP_PROMPTS } },
      };

    case "prompts/get": {
      const name = typeof params.name === "string" ? params.name : "";
      const promptArgs =
        params.arguments && typeof params.arguments === "object" && !Array.isArray(params.arguments)
          ? (params.arguments as Record<string, unknown>)
          : {};
      const prompt = getMcpPrompt(name, promptArgs);
      if (!prompt) {
        return {
          status: 404,
          payload: {
            jsonrpc: "2.0",
            id,
            error: { code: -32602, message: `Prompt not found: ${name}` },
          },
        };
      }
      return { status: 200, payload: { jsonrpc: "2.0", id, result: prompt } };
    }

    default:
      return {
        status: 404,
        payload: {
          jsonrpc: "2.0",
          id,
          error: { code: -32601, message: `Method not found: ${method}` },
        },
      };
  }
}
