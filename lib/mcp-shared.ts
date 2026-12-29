export const MCP_PROTOCOL_VERSION = "2025-03-26";
export const MCP_SERVER_INFO = {
  name: "runix-forge-mcp",
  title: "Runix Forge Android & Tailscale MCP Server",
  version: "2.4.0",
};

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface McpResourceDefinition {
  uri: string;
  name: string;
  description: string;
  mimeType: string;
}

export interface McpPromptDefinition {
  name: string;
  description: string;
  arguments: Array<{ name: string; description: string; required?: boolean }>;
}

export const MCP_TOOLS: McpToolDefinition[] = [
  {
    name: "runix_health_probe",
    description:
      "Check Runix Forge automation bridge status, ledger stats, fleet node counts, and active invariants.",
    inputSchema: {
      type: "object",
      properties: {
        device: { type: "string", description: "Optional caller device identifier" },
      },
    },
  },
  {
    name: "runix_calibrate_device",
    description:
      "Auto-identify Android or Linux hardware/firmware from getprop, uname, and /proc/meminfo output and return tuned CPU affinity, SQLite MMAP, thermal ceilings, and a calibration script.",
    inputSchema: {
      type: "object",
      properties: {
        probeText: { type: "string", description: "Raw shell output from getprop/uname/meminfo" },
        nodeId: { type: "string", description: "Optional fleet node ID to upsert when autoRegister is true" },
        autoRegister: { type: "boolean", description: "Register calibrated device into the fleet store" },
      },
      required: ["probeText"],
    },
  },
  {
    name: "runix_validate_script",
    description:
      "Lint bash/POSIX scripts against Termux $PREFIX, wake-lock, strict idempotency, and zero-container invariants.",
    inputSchema: {
      type: "object",
      properties: {
        code: { type: "string", description: "Shell or Python script content to validate" },
        filename: { type: "string", description: "Optional filename for context" },
      },
      required: ["code"],
    },
  },
  {
    name: "runix_remediate_script",
    description:
      "Automatically patch non-idempotent shell scripts with strict error handling, signal traps, $PREFIX guards, and atomic writes.",
    inputSchema: {
      type: "object",
      properties: {
        code: { type: "string", description: "Source script to remediate" },
        filename: { type: "string", description: "Optional filename" },
      },
      required: ["code"],
    },
  },
  {
    name: "runix_transpile_unit",
    description:
      "Bidirectionally transpile between Ubuntu systemd .service units and Android Termux runit scripts.",
    inputSchema: {
      type: "object",
      properties: {
        code: { type: "string", description: "Source systemd unit or runit script" },
        daemonName: { type: "string", description: "Daemon service name" },
        direction: {
          type: "string",
          enum: ["systemd_to_runit", "runit_to_systemd"],
          description: "Translation direction",
        },
      },
      required: ["code"],
    },
  },
  {
    name: "runix_stage_quarantine",
    description:
      "Package a script into a self-extracting Grey_Matrix quarantine stager with SHA-256 verification and atomic promotion.",
    inputSchema: {
      type: "object",
      properties: {
        code: { type: "string", description: "Payload script source code" },
        targetPath: { type: "string", description: "Destination path on target host" },
        taskId: { type: "string", description: "Identifier for quarantine isolation folder" },
      },
      required: ["code"],
    },
  },
  {
    name: "runix_list_scaffolds",
    description: "List canonical bare-metal Termux ARM64 and Ubuntu Linux scaffold templates.",
    inputSchema: {
      type: "object",
      properties: {
        targetFilter: {
          type: "string",
          description: "Filter by target/category/language (e.g. termux, ubuntu, rust, all)",
        },
      },
    },
  },
  {
    name: "runix_fleet_status",
    description:
      "Return all registered Android, Termux, Ubuntu, and Tailscale fleet nodes along with active thermal/offline alert evaluations.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "runix_tailscale_topology",
    description:
      "Return Tailscale-connected peers, Serve/Funnel commands, MagicDNS endpoints, and ACL policy JSON for zero-port private mesh operation.",
    inputSchema: {
      type: "object",
      properties: {
        magicDnsHost: { type: "string", description: "Optional tailnet DNS host (e.g. runix.tailnet.ts.net)" },
        port: { type: "number", description: "Local Runix Forge port (default 3000)" },
      },
    },
  },
  {
    name: "runix_android_intent",
    description:
      "Generate ready-to-run Android deep-link URLs, Chrome Intent URIs, ADB start commands, and broadcast commands for Tasker/MacroDroid.",
    inputSchema: {
      type: "object",
      properties: {
        tab: { type: "string", description: "Target tab (e.g. automation, terminal, telemetry, validator)" },
        action: { type: "string", description: "Optional automation action ID" },
        packageName: { type: "string", description: "Target Android package (default com.android.chrome)" },
      },
    },
  },
  {
    name: "runix_enqueue_job",
    description:
      "Queue a pull-based automation job for a connected Android/Termux/Ubuntu fleet node (or '*' for any node).",
    inputSchema: {
      type: "object",
      properties: {
        nodeId: { type: "string", description: "Target node ID or '*' for next available node" },
        action: { type: "string", description: "Action identifier (e.g. health_probe, thermal_throttle, device_probe)" },
        payload: { type: "object", description: "Optional JSON arguments for the node agent" },
      },
      required: ["action"],
    },
  },
  {
    name: "runix_list_jobs",
    description:
      "List recent pull-based agent jobs and their execution statuses (queued, running, completed, failed, dead_letter).",
    inputSchema: {
      type: "object",
      properties: {
        nodeId: { type: "string", description: "Optional filter by node ID" },
        status: { type: "string", description: "Optional filter by job status" },
      },
    },
  },
  {
    name: "runix_evaluate_playbooks",
    description:
      "Evaluate all enabled self-healing playbooks against current fleet telemetry and enqueue any triggered remediation jobs.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "runix_audit_log",
    description:
      "Retrieve recent append-only audit events covering webhook dispatches, MCP calls, token operations, and playbook triggers.",
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "number", description: "Maximum number of log entries (default 25, max 100)" },
      },
    },
  },
  {
    name: "runix_memory_search",
    description:
      "Search persistent Runix Forge AI memory (hardware baselines, past troubleshooting fixes, governance notes, and incidents).",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Keyword or symptom query" },
        nodeId: { type: "string", description: "Optional node ID filter" },
        limit: { type: "number", description: "Maximum entries to return (default 6)" },
      },
      required: ["query"],
    },
  },
  {
    name: "runix_memory_save",
    description:
      "Persist a new hardware baseline, calibration setting, governance rule, or troubleshooting fix into Runix Forge AI memory.",
    inputSchema: {
      type: "object",
      properties: {
        category: {
          type: "string",
          enum: ["calibration", "troubleshooting", "governance", "incident", "preference", "hardware_baseline"],
        },
        title: { type: "string", description: "Short summary title" },
        content: { type: "string", description: "Detailed verified memory note" },
        nodeId: { type: "string", description: "Optional fleet node ID" },
        tags: { type: "array", items: { type: "string" } },
      },
      required: ["title", "content"],
    },
  },
  {
    name: "runix_governance_status",
    description:
      "Return the active AI governance policy thresholds, fleet compliance snapshot, and latest governance diagnostic run.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
];

export const MCP_RESOURCES: McpResourceDefinition[] = [
  {
    uri: "runix://scaffolds",
    name: "Canonical Scaffolds Catalog",
    description: "Machine-readable index of Termux runit, SQLite WAL, Rust CLI, and Ubuntu systemd scaffolds.",
    mimeType: "application/json",
  },
  {
    uri: "runix://fleet",
    name: "Fleet & Tailscale Nodes",
    description: "Live snapshot of registered Android/Termux/Ubuntu/Tailscale nodes and alert rules.",
    mimeType: "application/json",
  },
  {
    uri: "runix://tailscale/policy",
    name: "Tailscale ACL Policy",
    description: "Recommended least-privilege tailnet ACL policy JSON with Runix hub, edge, and MCP tags.",
    mimeType: "application/json",
  },
  {
    uri: "runix://automation/openapi",
    name: "Android Automation OpenAPI 3.1",
    description: "Full REST webhook contract for Tasker, MacroDroid, Home Assistant, and Kotlin clients.",
    mimeType: "application/json",
  },
  {
    uri: "runix://system/invariants",
    name: "Runix Forge Constitutional Invariants",
    description: "Core bare-metal POSIX, idempotency, thermal, and zero-container rules.",
    mimeType: "text/plain",
  },
];

export const MCP_PROMPTS: McpPromptDefinition[] = [
  {
    name: "calibrate-android-node",
    description: "Inspect Android getprop/meminfo output and produce tuned CPU, SQLite, and thermal settings.",
    arguments: [
      { name: "probeText", description: "Raw output from runix_device_probe.sh", required: true },
    ],
  },
  {
    name: "audit-termux-script",
    description: "Audit a bash script for Termux $PREFIX, wake-lock safety, and f(f(x))=f(x) idempotency.",
    arguments: [
      { name: "code", description: "Shell script to audit and remediate", required: true },
    ],
  },
  {
    name: "wire-tailscale-mcp",
    description: "Step-by-step guide to connect an Android phone/tablet and MCP host over Tailscale.",
    arguments: [
      { name: "tailnetHost", description: "Your MagicDNS hostname (e.g. hub.tailnet.ts.net)", required: false },
    ],
  },
];

export function generateMcpClientConfigs(baseUrl: string): {
  claudeDesktopJson: string;
  cursorJson: string;
  geminiCliJson: string;
  vscodeJson: string;
  httpDirectJson: string;
} {
  const safeBase = (baseUrl || "http://127.0.0.1:3000").trim().replace(/\/+$/, "");
  const mcpUrl = `${safeBase}/api/mcp`;

  return {
    claudeDesktopJson: JSON.stringify(
      {
        mcpServers: {
          "runix-forge": {
            command: "node",
            args: ["runix_mcp_stdio_bridge.mjs"],
            env: {
              RUNIX_MCP_URL: mcpUrl,
              RUNIX_AUTOMATION_TOKEN: "<optional-bearer-token>",
            },
          },
        },
      },
      null,
      2
    ),
    cursorJson: JSON.stringify(
      {
        mcpServers: {
          "runix-forge": {
            url: mcpUrl,
            headers: {
              Authorization: "Bearer ${env:RUNIX_AUTOMATION_TOKEN}",
            },
          },
        },
      },
      null,
      2
    ),
    geminiCliJson: JSON.stringify(
      {
        mcpServers: {
          "runix-forge": {
            httpUrl: mcpUrl,
            headers: {
              Authorization: "Bearer ${RUNIX_AUTOMATION_TOKEN}",
            },
          },
        },
      },
      null,
      2
    ),
    vscodeJson: JSON.stringify(
      {
        servers: {
          "runix-forge": {
            type: "http",
            url: mcpUrl,
            headers: {
              Authorization: "Bearer ${input:runix_token}",
            },
          },
        },
      },
      null,
      2
    ),
    httpDirectJson: JSON.stringify(
      {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: "runix_fleet_status",
          arguments: {},
        },
      },
      null,
      2
    ),
  };
}
