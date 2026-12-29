import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { NextRequest } from "next/server";
import type {
  AgentJobStatus,
  AgentJobView,
  AuditLogView,
  FleetNodeView,
  PendingApprovalView,
  PlaybookActionType,
  PlaybookMetric,
  PlaybookOperator,
  PlaybookRuleView,
  ScopedTokenPublicView,
  ScopedTokenRole,
  TelemetrySample,
} from "@/lib/automation-types";
import type {
  AiDiagnosticRecord,
  AiGovernancePolicy,
  AiGovernanceSchedule,
  AiMemoryCategory,
  AiMemoryEntry,
  AiMemorySource,
  RotatingBackupMeta,
} from "@/lib/ai-memory-types";

export interface StoredDispatchReceipt {
  ok: boolean;
  action: string;
  status: "COMPLETED" | "INVARIANT_FAILED" | "INVALID_REQUEST";
  exitCode: number;
  idempotencyKey: string;
  deduplicated: boolean;
  source: string;
  digest: string;
  timestamp: string;
  summary: string;
  taskerVars: Record<string, string | number | boolean>;
  result: Record<string, unknown>;
  callbackStatus?: "sent" | "skipped" | "blocked" | "failed";
}

export type FleetNodeRecord = FleetNodeView;
export type AgentJobRecord = AgentJobView;
export type PlaybookRuleRecord = PlaybookRuleView;
export type PendingApprovalRecord = PendingApprovalView;
export type AuditLogEntry = AuditLogView;

export interface ScopedTokenRecord extends ScopedTokenPublicView {
  tokenHash: string;
}

export interface AlertRulesRecord {
  enabled: boolean;
  thermalWarningC: number;
  thermalCriticalC: number;
  batteryLowPercent: number;
  offlineTimeoutSec: number;
  cooldownSec: number;
  webhookUrl: string | null;
  updatedAt: string;
}

export interface PushSubscriptionRecord {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  createdAt: string;
}

interface PersistedState {
  version: number;
  receipts: Record<string, StoredDispatchReceipt>;
  history: StoredDispatchReceipt[];
  nodes: Record<string, FleetNodeRecord>;
  alertRules: AlertRulesRecord;
  lastAlertSentAtByKey: Record<string, string>;
  pushSubscriptions: PushSubscriptionRecord[];
  jobs: AgentJobRecord[];
  playbooks: PlaybookRuleRecord[];
  tokens: ScopedTokenRecord[];
  approvals: PendingApprovalRecord[];
  auditLogs: AuditLogEntry[];
  aiMemories: AiMemoryEntry[];
  aiGovernancePolicy: AiGovernancePolicy;
  aiDiagnostics: AiDiagnosticRecord[];
  governanceSchedule: AiGovernanceSchedule;
}

const MAX_HISTORY_ITEMS = 100;
const MAX_LEDGER_KEYS = 500;
const MAX_NODES = 100;
const MAX_TELEMETRY_SAMPLES = 24;
const MAX_JOBS = 200;
const MAX_PLAYBOOKS = 50;
const MAX_TOKENS = 50;
const MAX_APPROVALS = 100;
const MAX_AUDIT_LOGS = 300;
const MAX_AI_MEMORIES = 250;
const MAX_AI_DIAGNOSTICS = 100;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 90;
export const MAX_PAYLOAD_BYTES = 64 * 1024;

const rateBuckets = new Map<string, number[]>();

function resolveStoreDir(): string {
  const configured = process.env.RUNIX_DATA_DIR?.trim();
  return configured ? path.resolve(configured) : path.resolve(process.cwd(), ".runix-data");
}

function resolveStorePath(): string {
  const dir = resolveStoreDir();
  const filePath = path.resolve(dir, "automation-state.json");
  if (!filePath.startsWith(dir + path.sep)) {
    throw new Error("Invalid store path resolution");
  }
  return filePath;
}

function defaultAlertRules(): AlertRulesRecord {
  return {
    enabled: true,
    thermalWarningC: 42.0,
    thermalCriticalC: 44.0,
    batteryLowPercent: 20,
    offlineTimeoutSec: 300,
    cooldownSec: 300,
    webhookUrl: null,
    updatedAt: new Date().toISOString(),
  };
}

function defaultPlaybooks(): PlaybookRuleRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: "pb-thermal-mitigation",
      name: "Thermal Ceiling Mitigation",
      enabled: true,
      metric: "thermalC",
      operator: ">=",
      threshold: 44,
      actionType: "enqueue_job",
      jobAction: "thermal_throttle",
      jobPayload: { profile: "cool_safe", reason: "thermal_ceiling_exceeded" },
      targetNodeId: "*",
      cooldownSec: 300,
      lastTriggeredAt: null,
      createdAt: now,
    },
    {
      id: "pb-battery-reserve",
      name: "Low Battery Wake-Lock Guard",
      enabled: true,
      metric: "batteryPercent",
      operator: "<=",
      threshold: 15,
      actionType: "enqueue_job",
      jobAction: "health_probe",
      jobPayload: { mode: "battery_saver", releaseOptionalLocks: true },
      targetNodeId: "*",
      cooldownSec: 600,
      lastTriggeredAt: null,
      createdAt: now,
    },
  ];
}

function seedSamples(baseTemp: number, baseBattery: number | null): TelemetrySample[] {
  const now = Date.now();
  return Array.from({ length: 8 }, (_, idx) => {
    const offset = (7 - idx) * 60_000;
    const tempDelta = (idx % 3 === 0 ? -0.4 : idx % 2 === 0 ? 0.3 : 0.1) * (idx === 7 ? 0 : 1);
    return {
      ts: new Date(now - offset).toISOString(),
      thermalC: Number((baseTemp + tempDelta).toFixed(1)),
      batteryPercent:
        baseBattery === null ? null : Math.max(0, Math.min(100, baseBattery + (idx < 4 ? 1 : 0))),
    };
  });
}

function defaultAiGovernancePolicy(): AiGovernancePolicy {
  return {
    maxThermalC: 44.0,
    minBatteryPercent: 15,
    enforceIdempotency: true,
    requireApprovalForMutating: true,
    allowAutonomousJobEnqueue: false,
    memoryAutoCapture: true,
    maxContextMemories: 6,
    updatedAt: new Date().toISOString(),
  };
}

function defaultGovernanceSchedule(): AiGovernanceSchedule {
  return {
    enabled: false,
    intervalMinutes: 60,
    dryRunOnly: true,
    cooldownMinutes: 15,
    autoBackupEnabled: true,
    maxBackups: 7,
    lastRunAt: null,
    nextRunAt: null,
    lastStatus: null,
    lastSummary: null,
    lastComplianceScore: null,
    updatedAt: new Date().toISOString(),
  };
}

function defaultAiMemories(): AiMemoryEntry[] {
  const now = new Date().toISOString();
  return [
    {
      id: "mem_baseline_tabs9",
      category: "hardware_baseline",
      title: "Galaxy Tab S9 ARM64 Thermal & Affinity Baseline",
      content:
        "Snapdragon 8 Gen 2 (SM8550-AC) runs stably under Samsung DeX between 38.0°C and 41.5°C. Pin llama/worker processes to Cortex-A715/X3 cores with taskset mask 0xF0, SQLite WAL with 256MB mmap_size, and keep thermal ceiling <= 44.0°C to avoid Knox downclocking.",
      tags: ["tab-s9", "arm64", "thermal", "taskset", "sqlite"],
      nodeId: "tab-s9-arm64",
      pinned: true,
      confidence: 0.96,
      source: "system",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "mem_cgnat_mtu",
      category: "troubleshooting",
      title: "WireGuard / Tailscale CGNAT MTU Fragmentation Fix",
      content:
        "Cellular carriers drop or fragment UDP payloads above 1420 bytes. Clamp WireGuard wg0 MTU to 1420, set PersistentKeepalive = 25, and prefer Tailscale MagicDNS HTTPS Serve over exposed ports.",
      tags: ["wireguard", "tailscale", "mtu", "cgnat", "network"],
      nodeId: null,
      pinned: true,
      confidence: 0.94,
      source: "system",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "mem_idempotency_policy",
      category: "governance",
      title: "Strict POSIX & Termux Idempotency Mandate",
      content:
        "Every generated or remediated script must enforce f(f(x))=f(x), use $PREFIX and $HOME instead of hardcoded /usr/bin, define a command -v validation gate, include set -euo pipefail, and release termux-wake-lock in EXIT/SIGINT/SIGTERM traps.",
      tags: ["idempotency", "termux", "governance", "posix"],
      nodeId: null,
      pinned: true,
      confidence: 0.99,
      source: "system",
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function defaultState(): PersistedState {
  const now = new Date().toISOString();
  return {
    version: 5,
    receipts: {},
    history: [],
    nodes: {
      "tab-s9-arm64": {
        id: "tab-s9-arm64",
        name: "Samsung Galaxy Tab S9",
        platform: "termux_arm64",
        arch: "aarch64",
        batteryPercent: 86,
        thermalC: 39.4,
        wakeLock: true,
        wireguardHandshakeSec: 18,
        tailscaleIp: null,
        tailscaleHostname: null,
        tailnetOnline: null,
        tags: ["tag:runix-edge"],
        telemetrySamples: seedSamples(39.4, 86),
        lastSource: "baseline_profile",
        lastSeen: now,
      },
      "hp-470-g9": {
        id: "hp-470-g9",
        name: "HP 470 G9 Master Host",
        platform: "ubuntu_x86_64",
        arch: "x86_64",
        batteryPercent: 100,
        thermalC: 41.0,
        wakeLock: null,
        wireguardHandshakeSec: 12,
        tailscaleIp: null,
        tailscaleHostname: null,
        tailnetOnline: null,
        tags: ["tag:runix-hub"],
        telemetrySamples: seedSamples(41.0, 100),
        lastSource: "baseline_profile",
        lastSeen: now,
      },
    },
    alertRules: defaultAlertRules(),
    lastAlertSentAtByKey: {},
    pushSubscriptions: [],
    jobs: [],
    playbooks: defaultPlaybooks(),
    tokens: [],
    approvals: [],
    auditLogs: [],
    aiMemories: defaultAiMemories(),
    aiGovernancePolicy: defaultAiGovernancePolicy(),
    aiDiagnostics: [],
    governanceSchedule: defaultGovernanceSchedule(),
  };
}

let cachedState: PersistedState | null = null;
let pendingFlushTimer: ReturnType<typeof setTimeout> | null = null;

function readState(): PersistedState {
  if (cachedState) return cachedState;
  try {
    const filePath = resolveStorePath();
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, "utf8");
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      const fallback = defaultState();
      cachedState = {
        version: 5,
        receipts:
          parsed.receipts && typeof parsed.receipts === "object" ? parsed.receipts : {},
        history: Array.isArray(parsed.history) ? parsed.history.slice(0, MAX_HISTORY_ITEMS) : [],
        nodes:
          parsed.nodes && typeof parsed.nodes === "object" ? parsed.nodes : fallback.nodes,
        alertRules:
          parsed.alertRules && typeof parsed.alertRules === "object"
            ? { ...defaultAlertRules(), ...parsed.alertRules }
            : defaultAlertRules(),
        lastAlertSentAtByKey:
          parsed.lastAlertSentAtByKey && typeof parsed.lastAlertSentAtByKey === "object"
            ? parsed.lastAlertSentAtByKey
            : {},
        pushSubscriptions: Array.isArray(parsed.pushSubscriptions)
          ? parsed.pushSubscriptions.slice(0, 50)
          : [],
        jobs: Array.isArray(parsed.jobs) ? parsed.jobs.slice(0, MAX_JOBS) : [],
        playbooks: Array.isArray(parsed.playbooks)
          ? parsed.playbooks.slice(0, MAX_PLAYBOOKS)
          : defaultPlaybooks(),
        tokens: Array.isArray(parsed.tokens) ? parsed.tokens.slice(0, MAX_TOKENS) : [],
        approvals: Array.isArray(parsed.approvals) ? parsed.approvals.slice(0, MAX_APPROVALS) : [],
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs.slice(0, MAX_AUDIT_LOGS) : [],
        aiMemories: Array.isArray(parsed.aiMemories)
          ? parsed.aiMemories.slice(0, MAX_AI_MEMORIES)
          : defaultAiMemories(),
        aiGovernancePolicy:
          parsed.aiGovernancePolicy && typeof parsed.aiGovernancePolicy === "object"
            ? { ...defaultAiGovernancePolicy(), ...parsed.aiGovernancePolicy }
            : defaultAiGovernancePolicy(),
        aiDiagnostics: Array.isArray(parsed.aiDiagnostics)
          ? parsed.aiDiagnostics.slice(0, MAX_AI_DIAGNOSTICS)
          : [],
        governanceSchedule:
          parsed.governanceSchedule && typeof parsed.governanceSchedule === "object"
            ? { ...defaultGovernanceSchedule(), ...parsed.governanceSchedule }
            : defaultGovernanceSchedule(),
      };
      // Automatically prune explicitly expired unpinned memories on load
      const nowMs = Date.now();
      cachedState.aiMemories = cachedState.aiMemories.filter((m) => {
        if (m.pinned || !m.expiresAt) return true;
        const expMs = Date.parse(m.expiresAt);
        return !Number.isFinite(expMs) || expMs > nowMs;
      });
      return cachedState;
    }
  } catch {
    /* fallback to default in-memory state if filesystem is read-only */
  }
  cachedState = defaultState();
  return cachedState;
}

function flushStateToDisk(state: PersistedState): boolean {
  try {
    const dir = resolveStoreDir();
    const filePath = resolveStorePath();
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
    const tmpPath = path.resolve(
      dir,
      `automation-state.tmp.${process.pid}.${Date.now()}.${crypto.randomBytes(3).toString("hex")}`
    );
    if (!tmpPath.startsWith(dir + path.sep)) return false;
    fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), { mode: 0o600 });
    fs.renameSync(tmpPath, filePath);
    return true;
  } catch {
    return false;
  }
}

function writeState(state: PersistedState, immediate = false): void {
  cachedState = state;
  if (immediate) {
    if (pendingFlushTimer) {
      clearTimeout(pendingFlushTimer);
      pendingFlushTimer = null;
    }
    flushStateToDisk(state);
    return;
  }
  if (pendingFlushTimer) return;
  pendingFlushTimer = setTimeout(() => {
    pendingFlushTimer = null;
    if (cachedState) flushStateToDisk(cachedState);
  }, 150);
  if (typeof pendingFlushTimer === "object" && "unref" in pendingFlushTimer) {
    pendingFlushTimer.unref();
  }
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;
}

export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");
}

/* ==================== Audit Log ==================== */

export function recordAudit(entry: {
  actor: string;
  source: string;
  action: string;
  target: string;
  status: "ok" | "denied" | "error";
  detail: string;
}): AuditLogEntry {
  const state = readState();
  const record: AuditLogEntry = {
    id: makeId("aud"),
    ts: new Date().toISOString(),
    actor: entry.actor.slice(0, 80),
    source: entry.source.slice(0, 64),
    action: entry.action.slice(0, 80),
    target: entry.target.slice(0, 120),
    status: entry.status,
    detail: entry.detail.slice(0, 240),
  };
  state.auditLogs.unshift(record);
  if (state.auditLogs.length > MAX_AUDIT_LOGS) {
    state.auditLogs = state.auditLogs.slice(0, MAX_AUDIT_LOGS);
  }
  writeState(state);
  return record;
}

export function listAuditLogs(limit = 100): AuditLogEntry[] {
  const safeLimit = Math.max(1, Math.min(limit, MAX_AUDIT_LOGS));
  return readState().auditLogs.slice(0, safeLimit);
}

/* ==================== Receipts & Ledger ==================== */

export function getStoredReceipt(ledgerKey: string): StoredDispatchReceipt | null {
  return readState().receipts[ledgerKey] || null;
}

export function saveReceipt(ledgerKey: string | null, receipt: StoredDispatchReceipt): void {
  const state = readState();
  if (ledgerKey) {
    state.receipts[ledgerKey] = receipt;
    const keys = Object.keys(state.receipts);
    if (keys.length > MAX_LEDGER_KEYS) {
      const dropCount = keys.length - MAX_LEDGER_KEYS;
      for (let i = 0; i < dropCount; i++) {
        delete state.receipts[keys[i]];
      }
    }
  }
  state.history.unshift(receipt);
  if (state.history.length > MAX_HISTORY_ITEMS) {
    state.history = state.history.slice(0, MAX_HISTORY_ITEMS);
  }
  writeState(state);
}

export function getLedgerStats(): {
  ledgerEntries: number;
  historyCount: number;
  nodesCount: number;
  jobsCount: number;
  queuedJobsCount: number;
  playbooksCount: number;
  activeTokensCount: number;
  pendingApprovalsCount: number;
  auditCount: number;
  aiMemoriesCount: number;
  aiDiagnosticsCount: number;
  storageMode: "persistent_file" | "memory";
} {
  const state = readState();
  let fileExists = false;
  try {
    fileExists = fs.existsSync(resolveStorePath());
  } catch {
    fileExists = false;
  }
  const now = Date.now();
  const activeTokensCount = state.tokens.filter(
    (t) => !t.revokedAt && (!t.expiresAt || Date.parse(t.expiresAt) > now)
  ).length;
  return {
    ledgerEntries: Object.keys(state.receipts).length,
    historyCount: state.history.length,
    nodesCount: Object.keys(state.nodes).length,
    jobsCount: state.jobs.length,
    queuedJobsCount: state.jobs.filter((j) => j.status === "queued" || j.status === "running").length,
    playbooksCount: state.playbooks.length,
    activeTokensCount,
    pendingApprovalsCount: state.approvals.filter((a) => a.status === "pending").length,
    auditCount: state.auditLogs.length,
    aiMemoriesCount: state.aiMemories.length,
    aiDiagnosticsCount: state.aiDiagnostics.length,
    storageMode: fileExists ? "persistent_file" : "memory",
  };
}

export function checkStoreHealth(): {
  storageWritable: boolean;
  latencyMs: number;
  stats: ReturnType<typeof getLedgerStats>;
} {
  const start = Date.now();
  let storageWritable = false;
  try {
    const dir = resolveStoreDir();
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
    const probePath = path.resolve(dir, `.health.${process.pid}.${crypto.randomBytes(2).toString("hex")}`);
    if (probePath.startsWith(dir + path.sep)) {
      fs.writeFileSync(probePath, "ok", { mode: 0o600 });
      fs.unlinkSync(probePath);
      storageWritable = true;
    }
  } catch {
    storageWritable = false;
  }
  return {
    storageWritable,
    latencyMs: Math.max(0, Date.now() - start),
    stats: getLedgerStats(),
  };
}

export function listHistory(limit = 30): StoredDispatchReceipt[] {
  const safeLimit = Math.max(1, Math.min(limit, MAX_HISTORY_ITEMS));
  return readState().history.slice(0, safeLimit);
}

/* ==================== Fleet Nodes & Sparkline History ==================== */

export function listFleetNodes(): FleetNodeRecord[] {
  return Object.values(readState().nodes).sort((a, b) => b.lastSeen.localeCompare(a.lastSeen));
}

export function upsertFleetNode(node: FleetNodeRecord): FleetNodeRecord {
  const state = readState();
  const existing = state.nodes[node.id];
  const keys = Object.keys(state.nodes);
  if (!existing && keys.length >= MAX_NODES) {
    const oldest = Object.values(state.nodes).sort((a, b) =>
      a.lastSeen.localeCompare(b.lastSeen)
    )[0];
    if (oldest) delete state.nodes[oldest.id];
  }

  const samples = Array.isArray(existing?.telemetrySamples)
    ? [...existing.telemetrySamples]
    : [];
  if (node.batteryPercent !== null || node.thermalC !== null) {
    samples.push({
      ts: node.lastSeen,
      batteryPercent: node.batteryPercent,
      thermalC: node.thermalC,
    });
  }
  const trimmedSamples = samples.slice(-MAX_TELEMETRY_SAMPLES);
  const merged: FleetNodeRecord = {
    ...node,
    telemetrySamples: node.telemetrySamples?.length ? node.telemetrySamples.slice(-MAX_TELEMETRY_SAMPLES) : trimmedSamples,
  };
  state.nodes[node.id] = merged;
  writeState(state);
  return merged;
}

export function deleteFleetNode(id: string): boolean {
  const state = readState();
  if (!state.nodes[id]) return false;
  delete state.nodes[id];
  writeState(state);
  return true;
}

/* ==================== Agent Job Queue (Pull-Based) ==================== */

export function listAgentJobs(filter?: {
  nodeId?: string;
  status?: AgentJobStatus;
  limit?: number;
}): AgentJobRecord[] {
  const jobs = readState().jobs;
  const filtered = jobs.filter((job) => {
    if (filter?.nodeId && job.nodeId !== filter.nodeId && job.nodeId !== "*") return false;
    if (filter?.status && job.status !== filter.status) return false;
    return true;
  });
  const limit = Math.max(1, Math.min(filter?.limit ?? 100, MAX_JOBS));
  return filtered.slice(0, limit);
}

export function enqueueAgentJob(input: {
  nodeId: string;
  action: string;
  payload?: Record<string, unknown>;
  maxAttempts?: number;
  source?: string;
}): AgentJobRecord {
  const state = readState();
  const now = new Date().toISOString();
  const job: AgentJobRecord = {
    id: makeId("job"),
    nodeId: input.nodeId.trim().slice(0, 64) || "*",
    action: input.action.trim().slice(0, 64) || "health_probe",
    payload: input.payload && typeof input.payload === "object" ? input.payload : {},
    status: "queued",
    attempts: 0,
    maxAttempts:
      typeof input.maxAttempts === "number" && Number.isFinite(input.maxAttempts)
        ? Math.min(10, Math.max(1, Math.round(input.maxAttempts)))
        : 3,
    stdout: "",
    exitCode: null,
    digest: null,
    source: (input.source || "console").slice(0, 64),
    createdAt: now,
    updatedAt: now,
  };
  state.jobs.unshift(job);
  if (state.jobs.length > MAX_JOBS) {
    state.jobs = state.jobs.slice(0, MAX_JOBS);
  }
  writeState(state);
  return job;
}

export function claimNextAgentJob(nodeId: string): AgentJobRecord | null {
  const state = readState();
  const idx = state.jobs.findIndex(
    (j) => j.status === "queued" && (j.nodeId === nodeId || j.nodeId === "*")
  );
  if (idx === -1) return null;
  const target = state.jobs[idx];
  target.status = "running";
  target.attempts += 1;
  target.updatedAt = new Date().toISOString();
  writeState(state, true);
  return target;
}

export function updateAgentJobResult(
  id: string,
  patch: {
    status: AgentJobStatus;
    stdout?: string;
    exitCode?: number | null;
    digest?: string | null;
  }
): AgentJobRecord | null {
  const state = readState();
  const job = state.jobs.find((j) => j.id === id);
  if (!job) return null;

  if (patch.status === "failed" && job.attempts < job.maxAttempts) {
    job.status = "queued";
  } else if (patch.status === "failed" && job.attempts >= job.maxAttempts) {
    job.status = "dead_letter";
  } else {
    job.status = patch.status;
  }
  if (typeof patch.stdout === "string") {
    job.stdout = patch.stdout.slice(0, 8192);
  }
  if (patch.exitCode === null || (typeof patch.exitCode === "number" && Number.isFinite(patch.exitCode))) {
    job.exitCode = patch.exitCode;
  }
  if (patch.digest === null || typeof patch.digest === "string") {
    job.digest = patch.digest ? patch.digest.slice(0, 128) : null;
  }
  job.updatedAt = new Date().toISOString();
  writeState(state);
  return job;
}

/* ==================== Self-Healing Playbooks ==================== */

export function listPlaybooks(): PlaybookRuleRecord[] {
  return readState().playbooks;
}

export function upsertPlaybook(input: {
  id?: string;
  name: string;
  enabled?: boolean;
  metric: PlaybookMetric;
  operator: PlaybookOperator;
  threshold: number;
  actionType: PlaybookActionType;
  jobAction?: string;
  jobPayload?: Record<string, unknown>;
  targetNodeId?: string;
  cooldownSec?: number;
}): PlaybookRuleRecord {
  const state = readState();
  const now = new Date().toISOString();
  const safeId =
    input.id && input.id.trim()
      ? input.id.trim().replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 64)
      : makeId("pb");
  const existingIdx = state.playbooks.findIndex((p) => p.id === safeId);
  const existing = existingIdx >= 0 ? state.playbooks[existingIdx] : null;
  const record: PlaybookRuleRecord = {
    id: safeId,
    name: input.name.trim().slice(0, 80) || "Untitled Playbook",
    enabled: typeof input.enabled === "boolean" ? input.enabled : existing?.enabled ?? true,
    metric: input.metric,
    operator: input.operator,
    threshold: Number.isFinite(input.threshold) ? input.threshold : 44,
    actionType: input.actionType,
    jobAction: (input.jobAction || "health_probe").trim().slice(0, 64),
    jobPayload:
      input.jobPayload && typeof input.jobPayload === "object" ? input.jobPayload : {},
    targetNodeId: (input.targetNodeId || "*").trim().slice(0, 64) || "*",
    cooldownSec:
      typeof input.cooldownSec === "number" && Number.isFinite(input.cooldownSec)
        ? Math.min(86_400, Math.max(15, Math.round(input.cooldownSec)))
        : 300,
    lastTriggeredAt: existing?.lastTriggeredAt ?? null,
    createdAt: existing?.createdAt ?? now,
  };
  if (existingIdx >= 0) {
    state.playbooks[existingIdx] = record;
  } else {
    state.playbooks.unshift(record);
    if (state.playbooks.length > MAX_PLAYBOOKS) {
      state.playbooks = state.playbooks.slice(0, MAX_PLAYBOOKS);
    }
  }
  writeState(state);
  return record;
}

export function deletePlaybook(id: string): boolean {
  const state = readState();
  const before = state.playbooks.length;
  state.playbooks = state.playbooks.filter((p) => p.id !== id);
  if (state.playbooks.length === before) return false;
  writeState(state);
  return true;
}

export interface PlaybookTriggerEvent {
  playbookId: string;
  playbookName: string;
  nodeId: string;
  nodeName: string;
  metric: PlaybookMetric;
  observed: number;
  threshold: number;
  actionType: PlaybookActionType;
  enqueuedJobId?: string;
}

export function evaluatePlaybooksForNode(
  node: FleetNodeRecord
): PlaybookTriggerEvent[] {
  const state = readState();
  const now = Date.now();
  const events: PlaybookTriggerEvent[] = [];

  for (const pb of state.playbooks) {
    if (!pb.enabled) continue;
    if (pb.targetNodeId !== "*" && pb.targetNodeId !== node.id) continue;

    if (pb.lastTriggeredAt) {
      const elapsedSec = (now - Date.parse(pb.lastTriggeredAt)) / 1000;
      if (Number.isFinite(elapsedSec) && elapsedSec < pb.cooldownSec) continue;
    }

    let observed: number | null = null;
    if (pb.metric === "thermalC") {
      observed = node.thermalC;
    } else if (pb.metric === "batteryPercent") {
      if (node.platform === "ubuntu_x86_64") continue;
      observed = node.batteryPercent;
    } else if (pb.metric === "offlineSec") {
      if (node.lastSource === "baseline_profile") continue;
      const lastSeenMs = Date.parse(node.lastSeen);
      if (Number.isFinite(lastSeenMs)) {
        observed = Math.max(0, Math.round((now - lastSeenMs) / 1000));
      }
    }

    if (observed === null) continue;
    const matched =
      pb.operator === ">=" ? observed >= pb.threshold : observed <= pb.threshold;
    if (!matched) continue;

    pb.lastTriggeredAt = new Date(now).toISOString();
    let enqueuedJobId: string | undefined;
    if (pb.actionType === "enqueue_job") {
      const job = enqueueAgentJob({
        nodeId: node.id,
        action: pb.jobAction,
        payload: {
          ...pb.jobPayload,
          triggeredByPlaybook: pb.id,
          metric: pb.metric,
          observed,
          threshold: pb.threshold,
        },
        source: `playbook:${pb.id}`,
      });
      enqueuedJobId = job.id;
    }

    events.push({
      playbookId: pb.id,
      playbookName: pb.name,
      nodeId: node.id,
      nodeName: node.name,
      metric: pb.metric,
      observed,
      threshold: pb.threshold,
      actionType: pb.actionType,
      ...(enqueuedJobId ? { enqueuedJobId } : {}),
    });

    recordAudit({
      actor: "playbook_engine",
      source: pb.id,
      action: `playbook.trigger.${pb.actionType}`,
      target: node.id,
      status: "ok",
      detail: `${pb.name} (${pb.metric}=${observed} ${pb.operator} ${pb.threshold})${enqueuedJobId ? ` -> ${enqueuedJobId}` : ""}`,
    });
  }

  if (events.length > 0) {
    writeState(state);
  }
  return events;
}

export function evaluateAllPlaybooks(): PlaybookTriggerEvent[] {
  const nodes = listFleetNodes();
  const all: PlaybookTriggerEvent[] = [];
  for (const node of nodes) {
    all.push(...evaluatePlaybooksForNode(node));
  }
  return all;
}

/* ==================== Scoped Revocable Tokens (SHA-256 hashed) ==================== */

export function listScopedTokensPublic(): ScopedTokenPublicView[] {
  return readState().tokens.map(({ tokenHash: _omit, ...pub }) => {
    void _omit;
    return pub;
  });
}

export function createScopedToken(input: {
  label: string;
  role: ScopedTokenRole;
  allowedTools?: string[];
  expiresInDays?: number | null;
}): { token: string; record: ScopedTokenPublicView } {
  const state = readState();
  const raw = `rx_${crypto.randomBytes(24).toString("base64url")}`;
  const now = Date.now();
  const expiresAt =
    typeof input.expiresInDays === "number" && input.expiresInDays > 0
      ? new Date(now + Math.min(365, input.expiresInDays) * 86_400_000).toISOString()
      : null;

  const full: ScopedTokenRecord = {
    id: makeId("tok"),
    label: input.label.trim().slice(0, 64) || "Scoped Key",
    prefix: raw.slice(0, 9),
    tokenHash: hashToken(raw),
    role: input.role,
    allowedTools: Array.isArray(input.allowedTools)
      ? input.allowedTools.filter((t) => typeof t === "string" && t.trim()).slice(0, 32)
      : [],
    expiresAt,
    revokedAt: null,
    createdAt: new Date(now).toISOString(),
    lastUsedAt: null,
  };

  state.tokens.unshift(full);
  if (state.tokens.length > MAX_TOKENS) {
    state.tokens = state.tokens.slice(0, MAX_TOKENS);
  }
  writeState(state, true);

  const { tokenHash: _omit, ...pub } = full;
  void _omit;
  return { token: raw, record: pub };
}

export function revokeScopedToken(id: string): boolean {
  const state = readState();
  const token = state.tokens.find((t) => t.id === id);
  if (!token || token.revokedAt) return false;
  token.revokedAt = new Date().toISOString();
  writeState(state, true);
  return true;
}

function findActiveScopedToken(bearer: string): ScopedTokenRecord | null {
  if (!bearer) return null;
  const candidateHash = hashToken(bearer);
  const state = readState();
  const now = Date.now();
  for (const token of state.tokens) {
    if (token.revokedAt) continue;
    if (token.expiresAt && Date.parse(token.expiresAt) <= now) continue;
    if (timingSafeMatch(candidateHash, token.tokenHash)) {
      token.lastUsedAt = new Date(now).toISOString();
      writeState(state);
      return token;
    }
  }
  return null;
}

/* ==================== MCP Approval Gates ==================== */

export function listPendingApprovals(): PendingApprovalRecord[] {
  return readState().approvals;
}

export function createApprovalRequest(input: {
  toolName: string;
  arguments: Record<string, unknown>;
  requestedBy: string;
}): PendingApprovalRecord {
  const state = readState();
  const approval: PendingApprovalRecord = {
    id: makeId("apr"),
    toolName: input.toolName.slice(0, 80),
    arguments: input.arguments || {},
    requestedBy: input.requestedBy.slice(0, 80),
    status: "pending",
    createdAt: new Date().toISOString(),
    resolvedAt: null,
    resultText: null,
  };
  state.approvals.unshift(approval);
  if (state.approvals.length > MAX_APPROVALS) {
    state.approvals = state.approvals.slice(0, MAX_APPROVALS);
  }
  writeState(state, true);
  return approval;
}

export function resolveApprovalRequest(
  id: string,
  status: "approved" | "rejected",
  resultText: string
): PendingApprovalRecord | null {
  const state = readState();
  const approval = state.approvals.find((a) => a.id === id);
  if (!approval) return null;
  approval.status = status;
  approval.resolvedAt = new Date().toISOString();
  approval.resultText = resultText.slice(0, 4096);
  writeState(state, true);
  return approval;
}

/* ==================== Alert Rules, Cooldowns & Push ==================== */

export function listAlertRules(): AlertRulesRecord {
  return readState().alertRules;
}

export function updateAlertRules(
  patch: Partial<Omit<AlertRulesRecord, "updatedAt">>
): AlertRulesRecord {
  const state = readState();
  let safeWebhookUrl = state.alertRules.webhookUrl;
  if (patch.webhookUrl === null || patch.webhookUrl === "") {
    safeWebhookUrl = null;
  } else if (typeof patch.webhookUrl === "string") {
    const validated = validateOutboundCallbackUrl(patch.webhookUrl);
    safeWebhookUrl = validated ? validated.toString() : null;
  }

  const next: AlertRulesRecord = {
    enabled: typeof patch.enabled === "boolean" ? patch.enabled : state.alertRules.enabled,
    thermalWarningC:
      typeof patch.thermalWarningC === "number" && Number.isFinite(patch.thermalWarningC)
        ? Math.min(80, Math.max(30, patch.thermalWarningC))
        : state.alertRules.thermalWarningC,
    thermalCriticalC:
      typeof patch.thermalCriticalC === "number" && Number.isFinite(patch.thermalCriticalC)
        ? Math.min(90, Math.max(35, patch.thermalCriticalC))
        : state.alertRules.thermalCriticalC,
    batteryLowPercent:
      typeof patch.batteryLowPercent === "number" && Number.isFinite(patch.batteryLowPercent)
        ? Math.min(80, Math.max(5, Math.round(patch.batteryLowPercent)))
        : state.alertRules.batteryLowPercent,
    offlineTimeoutSec:
      typeof patch.offlineTimeoutSec === "number" && Number.isFinite(patch.offlineTimeoutSec)
        ? Math.min(86_400, Math.max(30, Math.round(patch.offlineTimeoutSec)))
        : state.alertRules.offlineTimeoutSec,
    cooldownSec:
      typeof patch.cooldownSec === "number" && Number.isFinite(patch.cooldownSec)
        ? Math.min(86_400, Math.max(30, Math.round(patch.cooldownSec)))
        : state.alertRules.cooldownSec,
    webhookUrl: safeWebhookUrl,
    updatedAt: new Date().toISOString(),
  };
  state.alertRules = next;
  writeState(state);
  return next;
}

export async function sendAlertWebhookIfDue(
  alertKey: string,
  payload: Record<string, unknown>,
  forceTest = false
): Promise<"sent" | "cooldown" | "skipped" | "blocked" | "failed"> {
  const state = readState();
  const webhookUrl = state.alertRules.webhookUrl;
  if (!webhookUrl) return "skipped";
  const safeUrl = validateOutboundCallbackUrl(webhookUrl);
  if (!safeUrl) return "blocked";

  const now = Date.now();
  const lastIso = state.lastAlertSentAtByKey[alertKey];
  if (!forceTest && lastIso) {
    const elapsedSec = (now - Date.parse(lastIso)) / 1000;
    if (Number.isFinite(elapsedSec) && elapsedSec < state.alertRules.cooldownSec) {
      return "cooldown";
    }
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(safeUrl.toString(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Runix-Alert-Key": alertKey,
      },
      body: JSON.stringify({
        service: "runix-forge",
        timestamp: new Date(now).toISOString(),
        ...payload,
      }),
      redirect: "error",
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      state.lastAlertSentAtByKey[alertKey] = new Date(now).toISOString();
      writeState(state);
      return "sent";
    }
    return "failed";
  } catch {
    return "failed";
  }
}

export function listPushSubscriptions(): PushSubscriptionRecord[] {
  return readState().pushSubscriptions;
}

export function savePushSubscription(sub: PushSubscriptionRecord): number {
  const state = readState();
  const filtered = state.pushSubscriptions.filter((s) => s.endpoint !== sub.endpoint);
  filtered.unshift(sub);
  state.pushSubscriptions = filtered.slice(0, 50);
  writeState(state);
  return state.pushSubscriptions.length;
}

export function removePushSubscription(endpoint: string): boolean {
  const state = readState();
  const before = state.pushSubscriptions.length;
  state.pushSubscriptions = state.pushSubscriptions.filter((s) => s.endpoint !== endpoint);
  if (state.pushSubscriptions.length === before) return false;
  writeState(state);
  return true;
}

/* ==================== Persistent AI Memory Vault ==================== */

export function listAiMemories(filter?: {
  category?: AiMemoryCategory;
  nodeId?: string;
  pinnedOnly?: boolean;
  query?: string;
  limit?: number;
}): AiMemoryEntry[] {
  const items = readState().aiMemories;
  const q = filter?.query?.trim().toLowerCase() || "";
  const filtered = items.filter((entry) => {
    if (filter?.category && entry.category !== filter.category) return false;
    if (filter?.pinnedOnly && !entry.pinned) return false;
    if (filter?.nodeId && entry.nodeId !== filter.nodeId && entry.nodeId !== null) return false;
    if (q) {
      const hay = `${entry.title} ${entry.content} ${entry.tags.join(" ")} ${entry.category}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  filtered.sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
  const limit = Math.max(1, Math.min(filter?.limit ?? 100, MAX_AI_MEMORIES));
  return filtered.slice(0, limit);
}

const DOMAIN_SYNONYMS: Record<string, string[]> = {
  thermal: ["temp", "temperature", "heat", "overheat", "overheating", "hot", "throttle", "knox", "celsius"],
  overheat: ["thermal", "throttle", "temperature", "knox", "cool"],
  overheating: ["thermal", "throttle", "temperature", "knox", "cool"],
  battery: ["charge", "charging", "power", "drain", "reserve", "low"],
  vpn: ["wireguard", "tailscale", "wg0", "mesh", "tunnel", "cgnat", "mtu"],
  drop: ["disconnect", "fragment", "fragmentation", "timeout", "stale", "keepalive"],
  network: ["mtu", "cgnat", "wireguard", "tailscale", "mesh", "udp", "derp"],
  sqlite: ["wal", "mmap", "database", "db", "checkpoint", "slow", "disk"],
  slow: ["latency", "throttle", "mmap", "wal", "jitter", "affinity", "taskset"],
  lock: ["wakelock", "wake-lock", "doze", "sigterm", "trap", "release"],
  security: ["auth", "token", "hmac", "cve", "ed25519", "approval", "rbac"],
  crash: ["panic", "oom", "exit", "error", "dead_letter", "failed"],
  cpu: ["core", "cores", "taskset", "affinity", "mask", "big.little", "snapdragon", "arm64"],
};

function tokenizeNormalized(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9._-]+/)
    .filter((t) => t.length >= 2);
}

function expandSemanticTokens(rawTokens: string[]): Set<string> {
  const expanded = new Set<string>(rawTokens);
  for (const t of rawTokens) {
    const syns = DOMAIN_SYNONYMS[t];
    if (syns) {
      for (const s of syns) expanded.add(s);
    }
    for (const [k, vals] of Object.entries(DOMAIN_SYNONYMS)) {
      if (vals.includes(t)) {
        expanded.add(k);
      }
    }
  }
  return expanded;
}

function charTrigrams(text: string): Set<string> {
  const s = text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const grams = new Set<string>();
  if (s.length < 3) return grams;
  for (let i = 0; i <= s.length - 3; i++) {
    grams.add(s.slice(i, i + 3));
  }
  return grams;
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection++;
  }
  return intersection / (a.size + b.size - intersection);
}

export function searchAiMemories(
  query: string,
  opts?: { category?: AiMemoryCategory; nodeId?: string | null; limit?: number }
): AiMemoryEntry[] {
  const state = readState();
  const limit = Math.max(
    1,
    Math.min(opts?.limit ?? state.aiGovernancePolicy.maxContextMemories ?? 6, 20)
  );
  const directTokens = tokenizeNormalized(query);
  const expandedTokens = expandSemanticTokens(directTokens);
  const queryTrigrams = charTrigrams(query);
  const docCount = Math.max(1, state.aiMemories.length);

  // Build IDF map across persistent memories
  const df = new Map<string, number>();
  const docTokenSets = state.aiMemories.map((m) => {
    const toks = new Set(tokenizeNormalized(`${m.title} ${m.content} ${m.tags.join(" ")} ${m.category}`));
    for (const t of toks) df.set(t, (df.get(t) || 0) + 1);
    return toks;
  });

  const scored = state.aiMemories.map((entry, idx) => {
    let score = entry.pinned ? 5 : 0;
    if (opts?.category && entry.category === opts.category) score += 3;
    if (opts?.nodeId && entry.nodeId === opts.nodeId) score += 4;

    const docTokens = docTokenSets[idx];
    const titleLower = entry.title.toLowerCase();
    const tagSet = new Set(entry.tags.map((t) => t.toLowerCase()));

    for (const token of expandedTokens) {
      const isDirect = directTokens.includes(token);
      const weight = isDirect ? 1 : 0.55;
      const idf = Math.log(1 + docCount / (1 + (df.get(token) || 0)));
      if (tagSet.has(token)) {
        score += 3 * weight * idf;
      } else if (titleLower.includes(token)) {
        score += 2.5 * weight * idf;
      } else if (docTokens.has(token)) {
        score += 1.2 * weight * idf;
      }
    }

    if (queryTrigrams.size > 0) {
      const docTrigrams = charTrigrams(`${entry.title} ${entry.tags.join(" ")}`);
      score += jaccardSimilarity(queryTrigrams, docTrigrams) * 2.5;
    }

    if (entry.confidence !== null) {
      score += entry.confidence * 0.6;
    }

    const ageDays = Math.max(0, (Date.now() - Date.parse(entry.updatedAt)) / 86_400_000);
    score += Math.max(0, 1.5 - ageDays * 0.05);
    return { entry, score };
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.entry);
}

export function formatMemoriesForPrompt(memories: AiMemoryEntry[]): string {
  if (!memories.length) return "No relevant persistent memories found.";
  return memories
    .map(
      (m, i) =>
        `[${i + 1}] (${m.category}${m.nodeId ? ` · node=${m.nodeId}` : ""}${m.pinned ? " · pinned" : ""}) ${m.title}: ${m.content}`
    )
    .join("\n");
}

export function createAiMemoryWithMeta(input: {
  category: AiMemoryCategory;
  title: string;
  content: string;
  tags?: string[];
  nodeId?: string | null;
  pinned?: boolean;
  confidence?: number | null;
  source?: AiMemorySource;
  expiresAt?: string | null;
  deduplicate?: boolean;
}): { memory: AiMemoryEntry; deduplicated: boolean } {
  const state = readState();
  const now = new Date().toISOString();
  const cleanTitle = input.title.trim().slice(0, 120) || "Untitled Memory";
  const cleanContent = input.content.trim().slice(0, 4000);
  const cleanNodeId = input.nodeId?.trim() ? input.nodeId.trim().slice(0, 64) : null;
  const cleanTags = Array.isArray(input.tags)
    ? Array.from(
        new Set(
          input.tags
            .filter((t): t is string => typeof t === "string")
            .map((t) => t.trim().toLowerCase().replace(/[^a-z0-9._-]/g, ""))
            .filter(Boolean)
        )
      ).slice(0, 10)
    : [];

  // Deduplication: merge exact title matches or near-identical content in same category & node
  if (input.deduplicate !== false) {
    const incomingTokens = new Set(tokenizeNormalized(`${cleanTitle} ${cleanContent}`));
    const normTitle = cleanTitle.toLowerCase();
    for (const existing of state.aiMemories) {
      const sameScope = existing.category === input.category && existing.nodeId === cleanNodeId;
      const exactTitle = existing.title.toLowerCase() === normTitle;
      const sim = sameScope
        ? jaccardSimilarity(
            incomingTokens,
            new Set(tokenizeNormalized(`${existing.title} ${existing.content}`))
          )
        : 0;
      if ((sameScope && exactTitle) || sim >= 0.85) {
        existing.content = cleanContent.length >= existing.content.length ? cleanContent : existing.content;
        existing.tags = Array.from(new Set([...existing.tags, ...cleanTags])).slice(0, 10);
        if (input.pinned) existing.pinned = true;
        if (typeof input.confidence === "number" && Number.isFinite(input.confidence)) {
          const clamped = Math.min(1, Math.max(0, Number(input.confidence.toFixed(2))));
          existing.confidence =
            existing.confidence === null ? clamped : Math.min(1, Math.max(existing.confidence, clamped));
        }
        if (input.expiresAt !== undefined) existing.expiresAt = input.expiresAt;
        existing.updatedAt = now;
        writeState(state);
        return { memory: existing, deduplicated: true };
      }
    }
  }

  const entry: AiMemoryEntry = {
    id: makeId("mem"),
    category: input.category,
    title: cleanTitle,
    content: cleanContent,
    tags: cleanTags,
    nodeId: cleanNodeId,
    pinned: Boolean(input.pinned),
    confidence:
      typeof input.confidence === "number" && Number.isFinite(input.confidence)
        ? Math.min(1, Math.max(0, Number(input.confidence.toFixed(2))))
        : null,
    source: input.source || "manual",
    expiresAt: input.expiresAt ?? null,
    createdAt: now,
    updatedAt: now,
  };
  state.aiMemories.unshift(entry);
  if (state.aiMemories.length > MAX_AI_MEMORIES) {
    const pinned = state.aiMemories.filter((m) => m.pinned);
    const unpinned = state.aiMemories.filter((m) => !m.pinned);
    state.aiMemories = [...pinned, ...unpinned].slice(0, MAX_AI_MEMORIES);
  }
  writeState(state);
  return { memory: entry, deduplicated: false };
}

export function createAiMemory(input: {
  category: AiMemoryCategory;
  title: string;
  content: string;
  tags?: string[];
  nodeId?: string | null;
  pinned?: boolean;
  confidence?: number | null;
  source?: AiMemorySource;
  expiresAt?: string | null;
  deduplicate?: boolean;
}): AiMemoryEntry {
  return createAiMemoryWithMeta(input).memory;
}

export function pruneExpiredAiMemories(maxAgeDays = 90): { removedCount: number; remainingCount: number } {
  const state = readState();
  const now = Date.now();
  const cutoff = now - Math.max(1, Math.min(3650, maxAgeDays)) * 86_400_000;
  const before = state.aiMemories.length;
  state.aiMemories = state.aiMemories.filter((m) => {
    if (m.pinned) return true;
    if (m.expiresAt) {
      const exp = Date.parse(m.expiresAt);
      if (Number.isFinite(exp) && exp <= now) return false;
    }
    const upd = Date.parse(m.updatedAt);
    if (Number.isFinite(upd) && upd < cutoff) return false;
    return true;
  });
  const removedCount = before - state.aiMemories.length;
  if (removedCount > 0) {
    writeState(state, true);
  }
  return { removedCount, remainingCount: state.aiMemories.length };
}

export function updateAiMemory(
  id: string,
  patch: Partial<Pick<AiMemoryEntry, "category" | "title" | "content" | "tags" | "nodeId" | "pinned" | "confidence">>
): AiMemoryEntry | null {
  const state = readState();
  const entry = state.aiMemories.find((m) => m.id === id);
  if (!entry) return null;
  if (patch.category) entry.category = patch.category;
  if (typeof patch.title === "string" && patch.title.trim()) entry.title = patch.title.trim().slice(0, 120);
  if (typeof patch.content === "string" && patch.content.trim()) entry.content = patch.content.trim().slice(0, 4000);
  if (Array.isArray(patch.tags)) {
    entry.tags = Array.from(
      new Set(
        patch.tags
          .filter((t): t is string => typeof t === "string")
          .map((t) => t.trim().toLowerCase().replace(/[^a-z0-9._-]/g, ""))
          .filter(Boolean)
      )
    ).slice(0, 10);
  }
  if (patch.nodeId === null || typeof patch.nodeId === "string") {
    entry.nodeId = patch.nodeId?.trim() ? patch.nodeId.trim().slice(0, 64) : null;
  }
  if (typeof patch.pinned === "boolean") entry.pinned = patch.pinned;
  if (patch.confidence === null || (typeof patch.confidence === "number" && Number.isFinite(patch.confidence))) {
    entry.confidence =
      patch.confidence === null ? null : Math.min(1, Math.max(0, Number(patch.confidence.toFixed(2))));
  }
  entry.updatedAt = new Date().toISOString();
  writeState(state);
  return entry;
}

export function deleteAiMemory(id: string): boolean {
  const state = readState();
  const before = state.aiMemories.length;
  state.aiMemories = state.aiMemories.filter((m) => m.id !== id);
  if (state.aiMemories.length === before) return false;
  writeState(state);
  return true;
}

/* ==================== AI Governance Policy & Diagnostics ==================== */

export function getAiGovernancePolicy(): AiGovernancePolicy {
  return readState().aiGovernancePolicy;
}

export function updateAiGovernancePolicy(
  patch: Partial<Omit<AiGovernancePolicy, "updatedAt">>
): AiGovernancePolicy {
  const state = readState();
  const curr = state.aiGovernancePolicy;
  const next: AiGovernancePolicy = {
    maxThermalC:
      typeof patch.maxThermalC === "number" && Number.isFinite(patch.maxThermalC)
        ? Math.min(90, Math.max(35, patch.maxThermalC))
        : curr.maxThermalC,
    minBatteryPercent:
      typeof patch.minBatteryPercent === "number" && Number.isFinite(patch.minBatteryPercent)
        ? Math.min(80, Math.max(5, Math.round(patch.minBatteryPercent)))
        : curr.minBatteryPercent,
    enforceIdempotency:
      typeof patch.enforceIdempotency === "boolean"
        ? patch.enforceIdempotency
        : curr.enforceIdempotency,
    requireApprovalForMutating:
      typeof patch.requireApprovalForMutating === "boolean"
        ? patch.requireApprovalForMutating
        : curr.requireApprovalForMutating,
    allowAutonomousJobEnqueue:
      typeof patch.allowAutonomousJobEnqueue === "boolean"
        ? patch.allowAutonomousJobEnqueue
        : curr.allowAutonomousJobEnqueue,
    memoryAutoCapture:
      typeof patch.memoryAutoCapture === "boolean"
        ? patch.memoryAutoCapture
        : curr.memoryAutoCapture,
    maxContextMemories:
      typeof patch.maxContextMemories === "number" && Number.isFinite(patch.maxContextMemories)
        ? Math.min(12, Math.max(1, Math.round(patch.maxContextMemories)))
        : curr.maxContextMemories,
    updatedAt: new Date().toISOString(),
  };
  state.aiGovernancePolicy = next;
  writeState(state);
  return next;
}

export function listAiDiagnostics(mode?: AiDiagnosticRecord["mode"], limit = 30): AiDiagnosticRecord[] {
  const items = readState().aiDiagnostics;
  const filtered = mode ? items.filter((d) => d.mode === mode) : items;
  return filtered.slice(0, Math.max(1, Math.min(limit, MAX_AI_DIAGNOSTICS)));
}

export function saveAiDiagnostic(
  input: Omit<AiDiagnosticRecord, "id" | "createdAt">
): AiDiagnosticRecord {
  const state = readState();
  const record: AiDiagnosticRecord = {
    ...input,
    id: makeId("diag"),
    createdAt: new Date().toISOString(),
  };
  state.aiDiagnostics.unshift(record);
  if (state.aiDiagnostics.length > MAX_AI_DIAGNOSTICS) {
    state.aiDiagnostics = state.aiDiagnostics.slice(0, MAX_AI_DIAGNOSTICS);
  }
  writeState(state);
  return record;
}

/* ==================== Scheduled Governance & Rotating Backups ==================== */

export function getGovernanceSchedule(): AiGovernanceSchedule {
  return readState().governanceSchedule;
}

export function updateGovernanceSchedule(
  patch: Partial<Omit<AiGovernanceSchedule, "updatedAt">>
): AiGovernanceSchedule {
  const state = readState();
  const curr = state.governanceSchedule;
  const intervalMinutes =
    typeof patch.intervalMinutes === "number" && Number.isFinite(patch.intervalMinutes)
      ? Math.max(5, Math.min(1440, Math.round(patch.intervalMinutes)))
      : curr.intervalMinutes;
  const enabled = typeof patch.enabled === "boolean" ? patch.enabled : curr.enabled;
  const nextRunAt =
    patch.nextRunAt !== undefined
      ? patch.nextRunAt
      : enabled
      ? new Date(Date.now() + intervalMinutes * 60_000).toISOString()
      : null;

  state.governanceSchedule = {
    enabled,
    intervalMinutes,
    dryRunOnly: typeof patch.dryRunOnly === "boolean" ? patch.dryRunOnly : curr.dryRunOnly,
    cooldownMinutes:
      typeof patch.cooldownMinutes === "number" && Number.isFinite(patch.cooldownMinutes)
        ? Math.max(1, Math.min(240, Math.round(patch.cooldownMinutes)))
        : curr.cooldownMinutes,
    autoBackupEnabled:
      typeof patch.autoBackupEnabled === "boolean"
        ? patch.autoBackupEnabled
        : curr.autoBackupEnabled,
    maxBackups:
      typeof patch.maxBackups === "number" && Number.isFinite(patch.maxBackups)
        ? Math.max(2, Math.min(30, Math.round(patch.maxBackups)))
        : curr.maxBackups,
    lastRunAt: patch.lastRunAt !== undefined ? patch.lastRunAt : curr.lastRunAt,
    nextRunAt,
    lastStatus: patch.lastStatus !== undefined ? patch.lastStatus : curr.lastStatus,
    lastSummary: patch.lastSummary !== undefined ? patch.lastSummary : curr.lastSummary,
    lastComplianceScore:
      patch.lastComplianceScore !== undefined
        ? patch.lastComplianceScore
        : curr.lastComplianceScore,
    updatedAt: new Date().toISOString(),
  };
  writeState(state);
  return state.governanceSchedule;
}

function resolveBackupsDir(): string {
  return path.resolve(resolveStoreDir(), "backups");
}

export function listRotatingBackups(): RotatingBackupMeta[] {
  try {
    const dir = resolveBackupsDir();
    if (!fs.existsSync(dir)) return [];
    const files = fs
      .readdirSync(dir)
      .filter((f) => /^runix-backup-[a-zA-Z0-9._-]+\.json$/.test(f))
      .map((filename) => {
        const full = path.resolve(dir, filename);
        const stat = fs.statSync(full);
        return {
          filename,
          sizeBytes: stat.size,
          createdAt: stat.mtime.toISOString(),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return files;
  } catch {
    return [];
  }
}

export function writeRotatingBackupSnapshot(maxKeep = 7): RotatingBackupMeta | null {
  try {
    const dir = resolveBackupsDir();
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const filename = `runix-backup-${stamp}.json`;
    const filePath = path.resolve(dir, filename);
    if (!filePath.startsWith(dir + path.sep)) return null;
    const payload = JSON.stringify(exportBackupSnapshot(), null, 2);
    fs.writeFileSync(filePath, payload, { mode: 0o600 });

    const all = listRotatingBackups();
    const keepCount = Math.max(2, Math.min(30, maxKeep));
    for (const old of all.slice(keepCount)) {
      const oldPath = path.resolve(dir, path.basename(old.filename));
      if (oldPath.startsWith(dir + path.sep) && fs.existsSync(oldPath)) {
        fs.unlinkSync(oldPath);
      }
    }

    const stat = fs.statSync(filePath);
    return {
      filename,
      sizeBytes: stat.size,
      createdAt: stat.mtime.toISOString(),
    };
  } catch {
    return null;
  }
}

export function readRotatingBackup(filename: string): string | null {
  try {
    const safeName = path.basename(filename);
    if (!/^runix-backup-[a-zA-Z0-9._-]+\.json$/.test(safeName)) return null;
    const dir = resolveBackupsDir();
    const filePath = path.resolve(dir, safeName);
    if (!filePath.startsWith(dir + path.sep) || !fs.existsSync(filePath)) return null;
    return fs.readFileSync(filePath, "utf8");
  } catch {
    return null;
  }
}

/* ==================== Backup & Restore (Omits Secret Hashes) ==================== */

export function exportBackupSnapshot() {
  const state = readState();
  return {
    schemaVersion: 5,
    exportedAt: new Date().toISOString(),
    nodes: Object.values(state.nodes),
    alertRules: state.alertRules,
    playbooks: state.playbooks,
    jobs: state.jobs.slice(0, 100),
    history: state.history.slice(0, 100),
    auditLogs: state.auditLogs.slice(0, 150),
    tokensMetadata: listScopedTokensPublic(),
    aiMemories: state.aiMemories,
    aiGovernancePolicy: state.aiGovernancePolicy,
    aiDiagnostics: state.aiDiagnostics.slice(0, 50),
  };
}

export function importBackupSnapshot(raw: Record<string, unknown>): {
  nodesRestored: number;
  playbooksRestored: number;
  jobsRestored: number;
  memoriesRestored: number;
  alertRulesUpdated: boolean;
  governancePolicyUpdated: boolean;
} {
  const state = readState();
  let nodesRestored = 0;
  let playbooksRestored = 0;
  let jobsRestored = 0;
  let memoriesRestored = 0;
  let alertRulesUpdated = false;
  let governancePolicyUpdated = false;

  if (Array.isArray(raw.nodes)) {
    for (const item of raw.nodes.slice(0, MAX_NODES)) {
      if (!item || typeof item !== "object") continue;
      const n = item as Partial<FleetNodeRecord>;
      if (typeof n.id !== "string" || !n.id.trim()) continue;
      const safeId = n.id.replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 64);
      if (!safeId) continue;
      state.nodes[safeId] = {
        id: safeId,
        name: typeof n.name === "string" ? n.name.slice(0, 80) : safeId,
        platform:
          n.platform === "termux_arm64" ||
          n.platform === "android_adb" ||
          n.platform === "ubuntu_x86_64"
            ? n.platform
            : "other",
        arch: typeof n.arch === "string" ? n.arch.slice(0, 24) : "aarch64",
        batteryPercent: typeof n.batteryPercent === "number" ? n.batteryPercent : null,
        thermalC: typeof n.thermalC === "number" ? n.thermalC : null,
        wakeLock: typeof n.wakeLock === "boolean" ? n.wakeLock : null,
        wireguardHandshakeSec:
          typeof n.wireguardHandshakeSec === "number" ? n.wireguardHandshakeSec : null,
        tailscaleIp: typeof n.tailscaleIp === "string" ? n.tailscaleIp : null,
        tailscaleHostname: typeof n.tailscaleHostname === "string" ? n.tailscaleHostname : null,
        tailnetOnline: typeof n.tailnetOnline === "boolean" ? n.tailnetOnline : null,
        tags: Array.isArray(n.tags)
          ? n.tags.filter((t): t is string => typeof t === "string").slice(0, 8)
          : undefined,
        telemetrySamples: Array.isArray(n.telemetrySamples)
          ? n.telemetrySamples.slice(-MAX_TELEMETRY_SAMPLES)
          : [],
        lastSource: typeof n.lastSource === "string" ? n.lastSource.slice(0, 48) : "backup_restore",
        lastSeen: typeof n.lastSeen === "string" ? n.lastSeen : new Date().toISOString(),
      };
      nodesRestored++;
    }
  }

  if (Array.isArray(raw.playbooks)) {
    for (const item of raw.playbooks.slice(0, MAX_PLAYBOOKS)) {
      if (!item || typeof item !== "object") continue;
      const p = item as Partial<PlaybookRuleRecord>;
      if (typeof p.name !== "string") continue;
      upsertPlaybook({
        id: typeof p.id === "string" ? p.id : undefined,
        name: p.name,
        enabled: p.enabled,
        metric:
          p.metric === "batteryPercent" || p.metric === "offlineSec" ? p.metric : "thermalC",
        operator: p.operator === "<=" ? "<=" : ">=",
        threshold: typeof p.threshold === "number" ? p.threshold : 44,
        actionType:
          p.actionType === "alert_only" || p.actionType === "webhook"
            ? p.actionType
            : "enqueue_job",
        jobAction: typeof p.jobAction === "string" ? p.jobAction : "health_probe",
        jobPayload:
          p.jobPayload && typeof p.jobPayload === "object" ? p.jobPayload : {},
        targetNodeId: typeof p.targetNodeId === "string" ? p.targetNodeId : "*",
        cooldownSec: typeof p.cooldownSec === "number" ? p.cooldownSec : 300,
      });
      playbooksRestored++;
    }
  }

  if (Array.isArray(raw.jobs)) {
    const existingIds = new Set(state.jobs.map((j) => j.id));
    for (const item of raw.jobs.slice(0, 50)) {
      if (!item || typeof item !== "object") continue;
      const j = item as Partial<AgentJobRecord>;
      if (typeof j.id !== "string" || existingIds.has(j.id)) continue;
      if (typeof j.nodeId !== "string" || typeof j.action !== "string") continue;
      state.jobs.push({
        id: j.id.slice(0, 64),
        nodeId: j.nodeId.slice(0, 64),
        action: j.action.slice(0, 64),
        payload: j.payload && typeof j.payload === "object" ? j.payload : {},
        status:
          j.status === "running" ||
          j.status === "completed" ||
          j.status === "failed" ||
          j.status === "dead_letter"
            ? j.status
            : "queued",
        attempts: typeof j.attempts === "number" ? j.attempts : 0,
        maxAttempts: typeof j.maxAttempts === "number" ? j.maxAttempts : 3,
        stdout: typeof j.stdout === "string" ? j.stdout.slice(0, 8192) : "",
        exitCode: typeof j.exitCode === "number" ? j.exitCode : null,
        digest: typeof j.digest === "string" ? j.digest : null,
        source: typeof j.source === "string" ? j.source : "backup_restore",
        createdAt: typeof j.createdAt === "string" ? j.createdAt : new Date().toISOString(),
        updatedAt: typeof j.updatedAt === "string" ? j.updatedAt : new Date().toISOString(),
      });
      jobsRestored++;
    }
    state.jobs = state.jobs.slice(0, MAX_JOBS);
  }

  if (Array.isArray(raw.aiMemories)) {
    const existingIds = new Set(state.aiMemories.map((m) => m.id));
    const validCategories: AiMemoryCategory[] = [
      "calibration",
      "troubleshooting",
      "governance",
      "incident",
      "preference",
      "hardware_baseline",
    ];
    for (const item of raw.aiMemories.slice(0, 100)) {
      if (!item || typeof item !== "object") continue;
      const m = item as Partial<AiMemoryEntry>;
      if (typeof m.title !== "string" || typeof m.content !== "string") continue;
      if (typeof m.id === "string" && existingIds.has(m.id)) continue;
      createAiMemory({
        category: validCategories.includes(m.category as AiMemoryCategory)
          ? (m.category as AiMemoryCategory)
          : "preference",
        title: m.title,
        content: m.content,
        tags: Array.isArray(m.tags) ? m.tags : [],
        nodeId: typeof m.nodeId === "string" ? m.nodeId : null,
        pinned: Boolean(m.pinned),
        confidence: typeof m.confidence === "number" ? m.confidence : null,
        source: "manual",
      });
      memoriesRestored++;
    }
  }

  if (raw.alertRules && typeof raw.alertRules === "object" && !Array.isArray(raw.alertRules)) {
    updateAlertRules(raw.alertRules as Partial<Omit<AlertRulesRecord, "updatedAt">>);
    alertRulesUpdated = true;
  }

  if (
    raw.aiGovernancePolicy &&
    typeof raw.aiGovernancePolicy === "object" &&
    !Array.isArray(raw.aiGovernancePolicy)
  ) {
    updateAiGovernancePolicy(
      raw.aiGovernancePolicy as Partial<Omit<AiGovernancePolicy, "updatedAt">>
    );
    governancePolicyUpdated = true;
  }

  writeState(state, true);
  return {
    nodesRestored,
    playbooksRestored,
    jobsRestored,
    memoriesRestored,
    alertRulesUpdated,
    governancePolicyUpdated,
  };
}

/* ==================== Auth & Rate Limiting ==================== */

export function getAuthMode(): "open_preview" | "bearer_enforced" | "hmac_enforced" {
  if (process.env.RUNIX_WEBHOOK_SECRET?.trim()) return "hmac_enforced";
  if (process.env.RUNIX_AUTOMATION_TOKEN?.trim()) return "bearer_enforced";
  return "open_preview";
}

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isSameOriginBrowserRequest(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    const parsedOrigin = new URL(origin);
    const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || "";
    return parsedOrigin.host === host;
  } catch {
    return false;
  }
}

export interface AuthResult {
  allowed: boolean;
  reason?: string;
  authMode: ReturnType<typeof getAuthMode>;
  actor: string;
  role: ScopedTokenRole | "console" | "preview" | "master";
  tokenId?: string;
  allowedTools?: string[];
}

export function verifyWebhookAuth(req: NextRequest, rawBody: string): AuthResult {
  const authMode = getAuthMode();
  const token = process.env.RUNIX_AUTOMATION_TOKEN?.trim() || "";
  const secret = process.env.RUNIX_WEBHOOK_SECRET?.trim() || "";

  const authHeader = req.headers.get("authorization") || "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

  if (bearer && bearer.startsWith("rx_")) {
    const scoped = findActiveScopedToken(bearer);
    if (!scoped) {
      return {
        allowed: false,
        authMode,
        actor: "revoked_or_unknown_token",
        role: "edge_agent",
        reason: "Scoped token is invalid, expired, or revoked.",
      };
    }
    return {
      allowed: true,
      authMode,
      actor: `token:${scoped.label}`,
      role: scoped.role,
      tokenId: scoped.id,
      allowedTools: scoped.allowedTools,
    };
  }

  if (!token && !secret) {
    if (process.env.RUNIX_REQUIRE_AUTH === "1") {
      return {
        allowed: false,
        authMode,
        actor: "anonymous",
        role: "edge_agent",
        reason: "RUNIX_REQUIRE_AUTH=1 is enabled, but no RUNIX_AUTOMATION_TOKEN or RUNIX_WEBHOOK_SECRET is configured.",
      };
    }
    return { allowed: true, authMode, actor: "preview_user", role: "preview" };
  }

  if (isSameOriginBrowserRequest(req) && req.headers.get("x-runix-console") === "1") {
    return { allowed: true, authMode, actor: "web_console", role: "console" };
  }

  if (secret) {
    const sigHeader = req.headers.get("x-runix-signature")?.trim() || "";
    const tsHeader = req.headers.get("x-runix-timestamp")?.trim() || "";
    if (!sigHeader || !tsHeader) {
      return {
        allowed: false,
        authMode,
        actor: "anonymous",
        role: "edge_agent",
        reason: "Missing X-Runix-Signature or X-Runix-Timestamp header.",
      };
    }
    const tsNum = Number(tsHeader);
    if (!Number.isFinite(tsNum) || Math.abs(Date.now() / 1000 - tsNum) > 300) {
      return {
        allowed: false,
        authMode,
        actor: "anonymous",
        role: "edge_agent",
        reason: "Webhook timestamp expired or invalid (must be within ±300s).",
      };
    }
    const expected = crypto
      .createHmac("sha256", secret)
      .update(`${tsHeader}.${rawBody}`, "utf8")
      .digest("hex");
    if (!timingSafeMatch(sigHeader.replace(/^sha256=/, ""), expected)) {
      return {
        allowed: false,
        authMode,
        actor: "anonymous",
        role: "edge_agent",
        reason: "Invalid HMAC signature.",
      };
    }
    return { allowed: true, authMode, actor: "hmac_client", role: "master" };
  }

  if (!bearer || !timingSafeMatch(bearer, token)) {
    return {
      allowed: false,
      authMode,
      actor: "anonymous",
      role: "edge_agent",
      reason: "Invalid or missing Authorization: Bearer token.",
    };
  }
  return { allowed: true, authMode, actor: "master_bearer", role: "master" };
}

export function checkRateLimit(req: NextRequest): {
  allowed: boolean;
  retryAfterSec: number;
} {
  const clientKey =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    req.headers.get("x-runix-source")?.trim() ||
    "default";

  const now = Date.now();
  const windowStart = now - RATE_WINDOW_MS;
  const timestamps = (rateBuckets.get(clientKey) || []).filter((t) => t > windowStart);

  if (timestamps.length >= RATE_MAX_REQUESTS) {
    const oldest = timestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + RATE_WINDOW_MS - now) / 1000));
    rateBuckets.set(clientKey, timestamps);
    return { allowed: false, retryAfterSec };
  }

  timestamps.push(now);
  rateBuckets.set(clientKey, timestamps);
  if (rateBuckets.size > 500) {
    const firstKey = rateBuckets.keys().next().value;
    if (firstKey) rateBuckets.delete(firstKey);
  }
  return { allowed: true, retryAfterSec: 0 };
}

/* ==================== Outbound URL Safety ==================== */

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    h === "localhost" ||
    h === "127.0.0.1" ||
    h === "0.0.0.0" ||
    h === "::1" ||
    h.endsWith(".local") ||
    h.endsWith(".internal")
  ) {
    return true;
  }
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  if (/^169\.254\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  const m172 = h.match(/^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

function isTailnetHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)*\.ts\.net$/.test(h)) return true;
  const m = h.match(/^100\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const second = Number(m[1]);
    return second >= 64 && second <= 127;
  }
  return h.startsWith("fd7a:115c:a1e0:");
}

export function validateOutboundCallbackUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    if (
      process.env.RUNIX_ALLOW_TAILNET_CALLBACKS === "1" &&
      isTailnetHost(parsed.hostname)
    ) {
      return parsed;
    }
    if (isPrivateOrLoopbackHost(parsed.hostname)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function dispatchOutboundCallback(
  callbackUrl: string,
  receipt: StoredDispatchReceipt
): Promise<"sent" | "blocked" | "failed"> {
  const safeUrl = validateOutboundCallbackUrl(callbackUrl);
  if (!safeUrl) return "blocked";

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(safeUrl.toString(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Runix-Digest": receipt.digest,
      },
      body: JSON.stringify(receipt),
      redirect: "error",
      signal: controller.signal,
    });
    clearTimeout(timer);
    return res.ok ? "sent" : "failed";
  } catch {
    return "failed";
  }
}
