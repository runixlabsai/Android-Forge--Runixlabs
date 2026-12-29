export interface TelemetrySample {
  ts: string;
  batteryPercent: number | null;
  thermalC: number | null;
}

export interface FleetNodeView {
  id: string;
  name: string;
  platform: "termux_arm64" | "android_adb" | "ubuntu_x86_64" | "other";
  arch: string;
  batteryPercent: number | null;
  thermalC: number | null;
  wakeLock: boolean | null;
  wireguardHandshakeSec: number | null;
  tailscaleIp?: string | null;
  tailscaleHostname?: string | null;
  tailnetOnline?: boolean | null;
  tags?: string[];
  telemetrySamples?: TelemetrySample[];
  lastSource: string;
  lastSeen: string;
}

export type AgentJobStatus =
  | "queued"
  | "running"
  | "completed"
  | "failed"
  | "dead_letter";

export interface AgentJobView {
  id: string;
  nodeId: string;
  action: string;
  payload: Record<string, unknown>;
  status: AgentJobStatus;
  attempts: number;
  maxAttempts: number;
  stdout: string;
  exitCode: number | null;
  digest: string | null;
  source: string;
  createdAt: string;
  updatedAt: string;
}

export type PlaybookMetric = "thermalC" | "batteryPercent" | "offlineSec";
export type PlaybookOperator = ">=" | "<=";
export type PlaybookActionType = "enqueue_job" | "alert_only" | "webhook";

export interface PlaybookRuleView {
  id: string;
  name: string;
  enabled: boolean;
  metric: PlaybookMetric;
  operator: PlaybookOperator;
  threshold: number;
  actionType: PlaybookActionType;
  jobAction: string;
  jobPayload: Record<string, unknown>;
  targetNodeId: string;
  cooldownSec: number;
  lastTriggeredAt: string | null;
  createdAt: string;
}

export type ScopedTokenRole = "edge_agent" | "mcp_client" | "operator";

export interface ScopedTokenPublicView {
  id: string;
  label: string;
  prefix: string;
  role: ScopedTokenRole;
  allowedTools: string[];
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface PendingApprovalView {
  id: string;
  toolName: string;
  arguments: Record<string, unknown>;
  requestedBy: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  resolvedAt: string | null;
  resultText: string | null;
}

export interface AuditLogView {
  id: string;
  ts: string;
  actor: string;
  source: string;
  action: string;
  target: string;
  status: "ok" | "denied" | "error";
  detail: string;
}

export interface HealthProbeView {
  ok: boolean;
  service: string;
  version: string;
  storageMode: "persistent_file" | "memory";
  storageWritable: boolean;
  latencyMs: number;
  authMode: "open_preview" | "bearer_enforced" | "hmac_enforced";
  geminiConfigured: boolean;
  vapidConfigured: boolean;
  stats: {
    ledgerEntries: number;
    historyCount: number;
    nodesCount: number;
    jobsCount: number;
    queuedJobsCount: number;
    playbooksCount: number;
    activeTokensCount: number;
    pendingApprovalsCount: number;
    auditCount: number;
  };
  timestamp: string;
}

export const MUTATING_MCP_TOOLS = [
  "runix_stage_quarantine",
  "runix_enqueue_job",
  "runix_evaluate_playbooks",
] as const;

export function isAllowedTailscaleTerminalUrl(rawUrl: string): {
  valid: boolean;
  normalized: string | null;
  reason?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, normalized: null, reason: "Enter a Tailscale ttyd endpoint URL." };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, normalized: null, reason: "URL format is invalid." };
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { valid: false, normalized: null, reason: "Only http:// or https:// endpoints are allowed." };
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  const isMagicDns = /^[a-z0-9-]+(\.[a-z0-9-]+)*\.ts\.net$/.test(host);
  const ipv4Match = host.match(/^100\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  const isCgnat = Boolean(
    ipv4Match && Number(ipv4Match[1]) >= 64 && Number(ipv4Match[1]) <= 127
  );
  if (isMagicDns) {
    if (parsed.protocol !== "https:") {
      return {
        valid: false,
        normalized: null,
        reason: "MagicDNS (.ts.net) terminals must use https:// via Tailscale Serve.",
      };
    }
    return { valid: true, normalized: parsed.toString() };
  }
  if (isCgnat) {
    return { valid: true, normalized: parsed.toString() };
  }
  return {
    valid: false,
    normalized: null,
    reason:
      "Terminal host must be restricted to your tailnet (https://*.ts.net or http(s)://100.64.0.0/10).",
  };
}
