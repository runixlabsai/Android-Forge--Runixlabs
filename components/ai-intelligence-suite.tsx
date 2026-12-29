"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  BrainCircuit,
  ShieldCheck,
  Sliders,
  Stethoscope,
  Database,
  Play,
  RefreshCw,
  Check,
  Copy,
  Pin,
  PinOff,
  Trash2,
  Pencil,
  Download,
  Plus,
  AlertTriangle,
  Sparkles,
  Search,
  X,
  BookmarkPlus,
  ListChecks,
  Clock,
  HardDriveDownload,
  Lock,
} from "lucide-react";
import {
  AI_MEMORY_CATEGORIES,
  type AiDiagnosticRecord,
  type AiGovernancePolicy,
  type AiGovernanceSchedule,
  type AiMemoryCategory,
  type AiMemoryEntry,
  type RotatingBackupMeta,
} from "@/lib/ai-memory-types";
import type { FleetNodeView } from "@/lib/automation-types";

type AiSection = "governance" | "calibration" | "troubleshoot" | "memory";

interface GovernanceFinding {
  title: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
  nodeId?: string;
  evidence: string;
  recommendation: string;
  suggestedJobAction?: string;
}

interface GovernanceAuditResult {
  modelUsed: string;
  complianceScore: number;
  riskLevel: string;
  summary: string;
  findings: GovernanceFinding[];
  memoryIdsUsed: string[];
  savedMemoryId: string | null;
  enqueuedJobs: string[];
}

interface GovernanceSnapshot {
  nodesCount: number;
  activeAlertsCount: number;
  pendingApprovalsCount: number;
  failedOrDeadJobsCount: number;
  playbooksCount: number;
}

interface CalibrationAdvisory {
  executiveSummary?: string;
  recommendedProfile?: string;
  recommendedTasksetMask?: string;
  recommendedThreads?: number;
  recommendedSqliteMmapMb?: number;
  recommendedThermalCeilingC?: number;
  warnings?: string[];
  tuningSteps?: Array<{ title: string; rationale: string; command: string }>;
  memoryNote?: string;
}

interface CalibrationBaseline {
  profileId: string;
  profileLabel: string;
  cpuAffinityMask: string;
  workerThreads: number;
  sqliteMmapMb: number;
  thermalThrottleC: number;
  thermalCriticalC: number;
  wireguardMtu: number;
  wakeLockPolicy: string;
}

interface CalibrationResult {
  modelUsed: string;
  baseline: CalibrationBaseline;
  advisory: CalibrationAdvisory;
  memoryIdsUsed: string[];
  savedMemoryId: string | null;
}

interface RecalledMemoryRef {
  id: string;
  title: string;
  category: string;
}

function formatUtcTimestamp(iso: string): string {
  if (!iso) return "—";
  return `${iso.replace("T", " ").slice(0, 19)} UTC`;
}

function severityBadgeClass(severity: string): string {
  if (severity === "CRITICAL") {
    return "bg-[#2b0909] text-[#fca5a5] border-[#7f1d1d]";
  }
  if (severity === "WARNING") {
    return "bg-[#2b1f05] text-[#fde047] border-[#713f12]";
  }
  return "bg-[#002b0e] text-[#86efac] border-[#0d3815]";
}

function riskBadgeClass(risk: string): string {
  if (risk === "CRITICAL") return "bg-[#2b0909] text-[#fca5a5] border-[#7f1d1d]";
  if (risk === "HIGH") return "bg-[#2b1205] text-[#fdba74] border-[#7c2d12]";
  if (risk === "MODERATE") return "bg-[#2b1f05] text-[#fde047] border-[#713f12]";
  return "bg-[#002b0e] text-[#39ff14] border-[#00ff66]/40";
}

function splitCodeBlocks(text: string): Array<{ type: "text" | "code"; lang?: string; content: string }> {
  const segments: Array<{ type: "text" | "code"; lang?: string; content: string }> = [];
  const regex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: "text", content: text.slice(lastIndex, match.index) });
    }
    segments.push({ type: "code", lang: match[1] || "sh", content: match[2].trimEnd() });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) {
    segments.push({ type: "text", content: text.slice(lastIndex) });
  }
  return segments;
}

const DEFAULT_POLICY: AiGovernancePolicy = {
  maxThermalC: 44.0,
  minBatteryPercent: 15,
  enforceIdempotency: true,
  requireApprovalForMutating: true,
  allowAutonomousJobEnqueue: false,
  memoryAutoCapture: true,
  maxContextMemories: 6,
  updatedAt: "",
};

export function AiIntelligenceSuite() {
  const [section, setSection] = useState<AiSection>("governance");
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);

  // Shared fleet nodes
  const [nodes, setNodes] = useState<FleetNodeView[]>([]);

  // Governance state
  const [policy, setPolicy] = useState<AiGovernancePolicy>(DEFAULT_POLICY);
  const [govSnapshot, setGovSnapshot] = useState<GovernanceSnapshot | null>(null);
  const [govDiagnostics, setGovDiagnostics] = useState<AiDiagnosticRecord[]>([]);
  const [govFocusArea, setGovFocusArea] = useState<string>(
    "Full fleet thermal safety, battery guardrails, idempotency, and approval gates."
  );
  const [govAuditResult, setGovAuditResult] = useState<GovernanceAuditResult | null>(null);
  const [isSavingPolicy, setIsSavingPolicy] = useState(false);
  const [isRunningAudit, setIsRunningAudit] = useState(false);

  // Schedule, Rotating Backups & Auth Hardening state
  const [schedule, setSchedule] = useState<AiGovernanceSchedule>({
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
    updatedAt: "",
  });
  const [rotatingBackups, setRotatingBackups] = useState<RotatingBackupMeta[]>([]);
  const [authHardening, setAuthHardening] = useState<{
    authMode: string;
    failClosedEnabled: boolean;
    hmacConfigured: boolean;
    bearerConfigured: boolean;
  } | null>(null);
  const [isSavingSchedule, setIsSavingSchedule] = useState(false);
  const [isRunningSweep, setIsRunningSweep] = useState(false);
  const [isRotatingBackup, setIsRotatingBackup] = useState(false);

  // Calibration state
  const [calNodeId, setCalNodeId] = useState<string>("");
  const [calProbeText, setCalProbeText] = useState<string>("");
  const [calGoal, setCalGoal] = useState<string>(
    "Maximize sustained bare-metal throughput while staying safely below Knox thermal throttling limits."
  );
  const [calSaveToMemory, setCalSaveToMemory] = useState<boolean>(true);
  const [calRegisterNode, setCalRegisterNode] = useState<boolean>(false);
  const [calResult, setCalResult] = useState<CalibrationResult | null>(null);
  const [isCalibrating, setIsCalibrating] = useState(false);

  // Troubleshooter state
  const [tsNodeId, setTsNodeId] = useState<string>("");
  const [tsSymptoms, setTsSymptoms] = useState<string>("");
  const [tsLogs, setTsLogs] = useState<string>("");
  const [tsIncludeMemory, setTsIncludeMemory] = useState<boolean>(true);
  const [tsIncludeFleet, setTsIncludeFleet] = useState<boolean>(true);
  const [tsIncludeJobs, setTsIncludeJobs] = useState<boolean>(true);
  const [tsIncludeAudit, setTsIncludeAudit] = useState<boolean>(true);
  const [tsRecalled, setTsRecalled] = useState<RecalledMemoryRef[]>([]);
  const [tsOutput, setTsOutput] = useState<string>("");
  const [tsModelUsed, setTsModelUsed] = useState<string | null>(null);
  const [isTroubleshooting, setIsTroubleshooting] = useState(false);
  const tsAbortRef = useRef<AbortController | null>(null);

  // Persistent Memory Vault state
  const [memories, setMemories] = useState<AiMemoryEntry[]>([]);
  const [memSearch, setMemSearch] = useState<string>("");
  const [memCategoryFilter, setMemCategoryFilter] = useState<string>("all");
  const [memPinnedOnly, setMemPinnedOnly] = useState<boolean>(false);
  const [editingMemId, setEditingMemId] = useState<string | null>(null);
  const [memForm, setMemForm] = useState<{
    category: AiMemoryCategory;
    title: string;
    content: string;
    tags: string;
    nodeId: string;
    pinned: boolean;
    ttlDays: string;
  }>({
    category: "troubleshooting",
    title: "",
    content: "",
    tags: "",
    nodeId: "",
    pinned: false,
    ttlDays: "",
  });
  const [showMemEditor, setShowMemEditor] = useState<boolean>(false);
  const [isSavingMem, setIsSavingMem] = useState<boolean>(false);
  const [isPruningMem, setIsPruningMem] = useState<boolean>(false);

  const flashNotice = useCallback((msg: string) => {
    setErrorMsg(null);
    setNotice(msg);
    setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  const handleCopy = useCallback((text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
  }, []);

  const loadGovernance = useCallback(async () => {
    const res = await fetch("/api/ai/governance", { cache: "no-store" });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `Governance load failed (${res.status})`);
    setGeminiConfigured(Boolean(data.geminiConfigured));
    if (data.policy) setPolicy(data.policy);
    if (data.snapshot) setGovSnapshot(data.snapshot);
    if (Array.isArray(data.diagnostics)) setGovDiagnostics(data.diagnostics);
  }, []);

  const loadNodes = useCallback(async () => {
    const res = await fetch("/api/automation/nodes", { cache: "no-store" });
    const data = await res.json();
    if (res.ok && Array.isArray(data.nodes)) {
      setNodes(data.nodes);
    }
  }, []);

  const loadMemories = useCallback(
    async (opts?: { q?: string; category?: string; pinnedOnly?: boolean }) => {
      const params = new URLSearchParams();
      const q = (opts?.q ?? memSearch).trim();
      const cat = opts?.category ?? memCategoryFilter;
      const pinned = opts?.pinnedOnly ?? memPinnedOnly;
      if (q) {
        params.set("q", q);
        params.set("ranked", "1");
      }
      if (cat && cat !== "all") params.set("category", cat);
      if (pinned) params.set("pinned", "1");
      const res = await fetch(`/api/ai/memory?${params.toString()}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Memory load failed (${res.status})`);
      if (Array.isArray(data.memories)) setMemories(data.memories);
    },
    [memSearch, memCategoryFilter, memPinnedOnly]
  );

  const loadSchedule = useCallback(async () => {
    const res = await fetch("/api/ai/governance/schedule", { cache: "no-store" });
    const data = await res.json();
    if (res.ok) {
      if (data.schedule) setSchedule(data.schedule);
      if (Array.isArray(data.rotatingBackups)) setRotatingBackups(data.rotatingBackups);
      if (data.authHardening) setAuthHardening(data.authHardening);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setErrorMsg(null);
    try {
      await Promise.all([loadGovernance(), loadSchedule(), loadNodes(), loadMemories()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load AI Core state.");
    }
  }, [loadGovernance, loadSchedule, loadNodes, loadMemories]);

  useEffect(() => {
    queueMicrotask(() => {
      void refreshAll();
    });
  }, [refreshAll]);

  // --- Governance handlers ---
  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingPolicy(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/ai/governance", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          maxThermalC: Number(policy.maxThermalC),
          minBatteryPercent: Number(policy.minBatteryPercent),
          enforceIdempotency: policy.enforceIdempotency,
          requireApprovalForMutating: policy.requireApprovalForMutating,
          allowAutonomousJobEnqueue: policy.allowAutonomousJobEnqueue,
          memoryAutoCapture: policy.memoryAutoCapture,
          maxContextMemories: Number(policy.maxContextMemories),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      if (data.policy) setPolicy(data.policy);
      flashNotice("Governance policy saved to persistent store.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save governance policy.");
    } finally {
      setIsSavingPolicy(false);
    }
  };

  const handleRunGovernanceAudit = async () => {
    setIsRunningAudit(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/ai/governance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ focusArea: govFocusArea.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setGovAuditResult({
        modelUsed: data.modelUsed,
        complianceScore: data.complianceScore,
        riskLevel: data.riskLevel,
        summary: data.summary,
        findings: Array.isArray(data.findings) ? data.findings : [],
        memoryIdsUsed: Array.isArray(data.memoryIdsUsed) ? data.memoryIdsUsed : [],
        savedMemoryId: data.savedMemoryId ?? null,
        enqueuedJobs: Array.isArray(data.enqueuedJobs) ? data.enqueuedJobs : [],
      });
      flashNotice(
        `AI Governance Audit complete (${data.complianceScore}/100, ${data.riskLevel}).`
      );
      void loadGovernance();
      if (data.savedMemoryId) void loadMemories();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "AI Governance audit failed.");
    } finally {
      setIsRunningAudit(false);
    }
  };

  const handleQueueFindingJob = async (finding: GovernanceFinding) => {
    setErrorMsg(null);
    const safeAction = (finding.suggestedJobAction || "health_probe")
      .replace(/[^a-zA-Z0-9._-]/g, "")
      .slice(0, 64);
    try {
      const res = await fetch("/api/automation/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nodeId: finding.nodeId || "*",
          action: safeAction || "health_probe",
          payload: { reason: finding.title, source: "ai_governance_ui" },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      flashNotice(`Queued fix job '${safeAction}' for ${finding.nodeId || "*"}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to queue job.");
    }
  };

  const handleSaveFindingMemory = async (finding: GovernanceFinding) => {
    setErrorMsg(null);
    try {
      const res = await fetch("/api/ai/memory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: "governance",
          title: finding.title,
          content: `${finding.severity}: ${finding.evidence} | Action: ${finding.recommendation}`,
          tags: ["governance", finding.severity.toLowerCase()],
          nodeId: finding.nodeId || null,
          source: "ai_governance",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      flashNotice(`Saved finding '${finding.title}' to Memory Vault.`);
      void loadMemories();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save memory.");
    }
  };

  // --- Calibration handlers ---
  const handleRunCalibration = async () => {
    setIsCalibrating(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/ai/calibrate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nodeId: calNodeId || undefined,
          probeText: calProbeText.trim() || undefined,
          goal: calGoal.trim(),
          saveToMemory: calSaveToMemory,
          registerNode: calRegisterNode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setCalResult({
        modelUsed: data.modelUsed,
        baseline: data.baseline,
        advisory: data.advisory || {},
        memoryIdsUsed: Array.isArray(data.memoryIdsUsed) ? data.memoryIdsUsed : [],
        savedMemoryId: data.savedMemoryId ?? null,
      });
      flashNotice("AI Calibration advisory generated.");
      if (data.savedMemoryId) void loadMemories();
      if (calRegisterNode) void loadNodes();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "AI Calibration failed.");
    } finally {
      setIsCalibrating(false);
    }
  };

  // --- Troubleshooter handlers ---
  const handleRunTroubleshoot = async () => {
    if (!tsSymptoms.trim() && !tsLogs.trim()) {
      setErrorMsg("Enter problem symptoms or paste error logs before running diagnosis.");
      return;
    }
    tsAbortRef.current?.abort();
    const controller = new AbortController();
    tsAbortRef.current = controller;

    setIsTroubleshooting(true);
    setErrorMsg(null);
    setTsOutput("");
    setTsRecalled([]);
    setTsModelUsed(null);

    try {
      const res = await fetch("/api/ai/troubleshoot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          nodeId: tsNodeId || undefined,
          symptoms: tsSymptoms.trim(),
          logs: tsLogs.trim(),
          includeMemory: tsIncludeMemory,
          includeFleet: tsIncludeFleet,
          includeJobs: tsIncludeJobs,
          includeAudit: tsIncludeAudit,
        }),
      });

      const contentType = res.headers.get("content-type") || "";
      if (!res.ok || !contentType.includes("text/event-stream") || !res.body) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `HTTP ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let accumulated = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split("\n\n");
        buffer = frames.pop() || "";

        for (const frame of frames) {
          const line = frame.trim();
          if (!line.startsWith("data:")) continue;
          const payload = JSON.parse(line.slice(5).trim()) as {
            meta?: { modelUsed?: string; memoriesRecalled?: RecalledMemoryRef[] };
            delta?: string;
            error?: string;
            done?: boolean;
            modelUsed?: string;
          };
          if (payload.error) {
            throw new Error(payload.error);
          }
          if (payload.meta) {
            setTsModelUsed(payload.meta.modelUsed || null);
            if (Array.isArray(payload.meta.memoriesRecalled)) {
              setTsRecalled(payload.meta.memoriesRecalled);
            }
          }
          if (payload.delta) {
            accumulated += payload.delta;
            setTsOutput(accumulated);
          }
          if (payload.done && payload.modelUsed) {
            setTsModelUsed(payload.modelUsed);
          }
        }
      }
      flashNotice("Streaming root-cause diagnosis finished.");
    } catch (err) {
      if ((err as Error)?.name === "AbortError") {
        flashNotice("Diagnosis stream stopped.");
      } else {
        setErrorMsg(err instanceof Error ? err.message : "AI Troubleshooting failed.");
      }
    } finally {
      setIsTroubleshooting(false);
    }
  };

  const handleSaveTroubleshootingMemory = async () => {
    if (!tsOutput.trim()) return;
    setErrorMsg(null);
    const titleSeed = tsSymptoms.trim().slice(0, 72) || "Troubleshooting resolution";
    try {
      const res = await fetch("/api/ai/memory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: "troubleshooting",
          title: titleSeed,
          content: tsOutput.slice(0, 3500),
          tags: ["troubleshooting", tsNodeId || "fleet"],
          nodeId: tsNodeId || null,
          source: "ai_troubleshooting",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      flashNotice("Resolution saved to persistent Memory Vault.");
      void loadMemories();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save resolution.");
    }
  };

  const handleSaveSchedule = async () => {
    setIsSavingSchedule(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/ai/governance/schedule", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: schedule.enabled,
          intervalMinutes: Number(schedule.intervalMinutes),
          dryRunOnly: schedule.dryRunOnly,
          cooldownMinutes: Number(schedule.cooldownMinutes),
          autoBackupEnabled: schedule.autoBackupEnabled,
          maxBackups: Number(schedule.maxBackups),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      if (data.schedule) setSchedule(data.schedule);
      flashNotice("Governance sweep schedule saved.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save schedule.");
    } finally {
      setIsSavingSchedule(false);
    }
  };

  const handleRunSweepNow = async () => {
    setIsRunningSweep(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/ai/governance/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      if (data.schedule) setSchedule(data.schedule);
      if (Array.isArray(data.rotatingBackups)) setRotatingBackups(data.rotatingBackups);
      flashNotice(data.summary || "Policy sweep completed.");
      void loadGovernance();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Policy sweep failed.");
    } finally {
      setIsRunningSweep(false);
    }
  };

  const handleRotateBackupNow = async () => {
    setIsRotatingBackup(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/ai/governance/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "rotate_backup" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      if (Array.isArray(data.rotatingBackups)) setRotatingBackups(data.rotatingBackups);
      flashNotice(`Saved rotating backup: ${data.snapshot?.filename || "snapshot"}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Backup rotation failed.");
    } finally {
      setIsRotatingBackup(false);
    }
  };

  const handlePruneMemories = async () => {
    setIsPruningMem(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/ai/memory?prune=1&maxAgeDays=90", { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      flashNotice(`Pruned ${data.removedCount || 0} expired/stale unpinned memories.`);
      void loadMemories();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to prune memories.");
    } finally {
      setIsPruningMem(false);
    }
  };

  // --- Memory Vault handlers ---
  const openCreateMemory = () => {
    setEditingMemId(null);
    setMemForm({
      category: "troubleshooting",
      title: "",
      content: "",
      tags: "",
      nodeId: "",
      pinned: false,
      ttlDays: "",
    });
    setShowMemEditor(true);
  };

  const openEditMemory = (entry: AiMemoryEntry) => {
    setEditingMemId(entry.id);
    setMemForm({
      category: entry.category,
      title: entry.title,
      content: entry.content,
      tags: entry.tags.join(", "),
      nodeId: entry.nodeId || "",
      pinned: entry.pinned,
      ttlDays: "",
    });
    setShowMemEditor(true);
  };

  const handleSaveMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memForm.title.trim() || !memForm.content.trim()) {
      setErrorMsg("Both title and content are required.");
      return;
    }
    setIsSavingMem(true);
    setErrorMsg(null);
    try {
      const method = editingMemId ? "PATCH" : "POST";
      const parsedTtl = Number(memForm.ttlDays);
      const payload = {
        ...(editingMemId ? { id: editingMemId } : {}),
        category: memForm.category,
        title: memForm.title.trim(),
        content: memForm.content.trim(),
        tags: memForm.tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        nodeId: memForm.nodeId.trim() || null,
        pinned: memForm.pinned,
        ...(!editingMemId && Number.isFinite(parsedTtl) && parsedTtl > 0
          ? { ttlDays: parsedTtl }
          : {}),
        ...(editingMemId ? {} : { source: "manual" }),
      };
      const res = await fetch("/api/ai/memory", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setShowMemEditor(false);
      setEditingMemId(null);
      flashNotice(
        editingMemId
          ? "Memory entry updated."
          : data.deduplicated
          ? "Merged into existing matching memory entry (deduplicated)."
          : "Memory entry created."
      );
      void loadMemories();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save memory entry.");
    } finally {
      setIsSavingMem(false);
    }
  };

  const handleTogglePin = async (entry: AiMemoryEntry) => {
    setErrorMsg(null);
    try {
      const res = await fetch("/api/ai/memory", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: entry.id, pinned: !entry.pinned }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      flashNotice(entry.pinned ? "Memory unpinned." : "Memory pinned for priority recall.");
      void loadMemories();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to update pin.");
    }
  };

  const handleDeleteMemory = async (id: string) => {
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/ai/memory?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      flashNotice("Memory entry deleted.");
      void loadMemories();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to delete memory.");
    }
  };

  const handleExportMemories = () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), count: memories.length, memories }, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `runix-ai-memory-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    flashNotice(`Exported ${memories.length} memory entries.`);
  };

  const navTabs: Array<{ id: AiSection; label: string; icon: React.ReactNode }> = [
    { id: "governance", label: "Governance", icon: <ShieldCheck className="w-3.5 h-3.5" /> },
    { id: "calibration", label: "AI Calibration", icon: <Sliders className="w-3.5 h-3.5" /> },
    { id: "troubleshoot", label: "Troubleshooter", icon: <Stethoscope className="w-3.5 h-3.5" /> },
    { id: "memory", label: `Memory Vault (${memories.length})`, icon: <Database className="w-3.5 h-3.5" /> },
  ];

  return (
    <div id="ai-intelligence-suite" className="max-w-7xl mx-auto space-y-4 font-mono text-xs">
      {/* Header Banner */}
      <div className="bg-[#020502] border border-[#0d3815] rounded-lg p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded bg-[#001507] border border-[#00ff66]/40 flex items-center justify-center shrink-0">
            <BrainCircuit className="w-5 h-5 text-[#00ff66]" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#ffffff] uppercase tracking-wider">
              AI Core: Governance, Calibration, Troubleshooting &amp; Memory
            </h2>
            <p className="text-[11px] text-[#4ade80]/70 mt-0.5">
              Persistent AI memory vault and live server-side diagnostics grounded in fleet telemetry, audit logs, and policy invariants.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {geminiConfigured !== null && (
            <span
              className={`px-2 py-1 rounded text-[10px] font-bold border ${
                geminiConfigured
                  ? "bg-[#002b0e] text-[#39ff14] border-[#00ff66]/40"
                  : "bg-[#2b1f05] text-[#fde047] border-[#713f12]"
              }`}
            >
              {geminiConfigured ? "LIVE AI READY" : "KEY REQUIRED IN SECRETS"}
            </span>
          )}
          <button
            type="button"
            onClick={() => void refreshAll()}
            className="min-h-[36px] px-3 rounded bg-[#001507] hover:bg-[#002b0e] border border-[#0d3815] text-[#86efac] flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {/* Notices & Errors */}
      {notice && (
        <div className="px-3 py-2 rounded bg-[#002b0e] border border-[#00ff66]/50 text-[#86efac] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Check className="w-3.5 h-3.5 text-[#39ff14] shrink-0" />
            <span>{notice}</span>
          </div>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="px-3 py-2.5 rounded bg-[#2b0909] border border-[#7f1d1d] text-[#fca5a5] flex items-start justify-between gap-2">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          <button type="button" onClick={() => setErrorMsg(null)} className="cursor-pointer shrink-0">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {navTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSection(t.id)}
            className={`min-h-[40px] px-3.5 rounded border flex items-center gap-2 shrink-0 cursor-pointer transition-colors ${
              section === t.id
                ? "bg-[#001507] text-[#ffffff] border-[#00ff66]/60 font-bold"
                : "bg-[#020502] text-[#4ade80]/70 border-[#0d3815] hover:text-[#86efac] hover:bg-[#040e06]"
            }`}
          >
            <span className={section === t.id ? "text-[#00ff66]" : ""}>{t.icon}</span>
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* SECTION 1: AI GOVERNANCE */}
      {section === "governance" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Snapshot + Policy Editor */}
          <div className="lg:col-span-5 space-y-4">
            {govSnapshot && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <div className="bg-[#020502] border border-[#0d3815] rounded p-2.5">
                  <div className="text-[10px] text-[#4ade80]/60 uppercase">Fleet Nodes</div>
                  <div className="text-lg font-bold text-[#ffffff]">{govSnapshot.nodesCount}</div>
                </div>
                <div className="bg-[#020502] border border-[#0d3815] rounded p-2.5">
                  <div className="text-[10px] text-[#4ade80]/60 uppercase">Active Alerts</div>
                  <div className={`text-lg font-bold ${govSnapshot.activeAlertsCount > 0 ? "text-[#fde047]" : "text-[#39ff14]"}`}>
                    {govSnapshot.activeAlertsCount}
                  </div>
                </div>
                <div className="bg-[#020502] border border-[#0d3815] rounded p-2.5">
                  <div className="text-[10px] text-[#4ade80]/60 uppercase">Pending Approvals</div>
                  <div className="text-lg font-bold text-[#86efac]">{govSnapshot.pendingApprovalsCount}</div>
                </div>
                <div className="bg-[#020502] border border-[#0d3815] rounded p-2.5">
                  <div className="text-[10px] text-[#4ade80]/60 uppercase">Failed / DLQ Jobs</div>
                  <div className={`text-lg font-bold ${govSnapshot.failedOrDeadJobsCount > 0 ? "text-[#fca5a5]" : "text-[#39ff14]"}`}>
                    {govSnapshot.failedOrDeadJobsCount}
                  </div>
                </div>
                <div className="bg-[#020502] border border-[#0d3815] rounded p-2.5">
                  <div className="text-[10px] text-[#4ade80]/60 uppercase">Playbooks</div>
                  <div className="text-lg font-bold text-[#ffffff]">{govSnapshot.playbooksCount}</div>
                </div>
                <div className="bg-[#020502] border border-[#0d3815] rounded p-2.5">
                  <div className="text-[10px] text-[#4ade80]/60 uppercase">Memories</div>
                  <div className="text-lg font-bold text-[#00ff66]">{memories.length}</div>
                </div>
              </div>
            )}

            <form
              onSubmit={handleSavePolicy}
              className="bg-[#020502] border border-[#0d3815] rounded-lg p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase text-[#86efac] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#00ff66]" />
                  <span>Active Governance Policy</span>
                </h3>
                {policy.updatedAt && (
                  <span className="text-[10px] text-[#4ade80]/50">
                    {formatUtcTimestamp(policy.updatedAt)}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <label className="space-y-1">
                  <span className="text-[10px] text-[#4ade80]/70 block">Max Thermal (°C)</span>
                  <input
                    type="number"
                    step="0.5"
                    min="25"
                    max="85"
                    value={policy.maxThermalC}
                    onChange={(e) => setPolicy({ ...policy, maxThermalC: Number(e.target.value) })}
                    className="w-full min-h-[38px] bg-[#000000] border border-[#0d3815] focus:border-[#00ff66] rounded px-2.5 text-[#ffffff] outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-[#4ade80]/70 block">Min Battery (%)</span>
                  <input
                    type="number"
                    min="5"
                    max="80"
                    value={policy.minBatteryPercent}
                    onChange={(e) =>
                      setPolicy({ ...policy, minBatteryPercent: Number(e.target.value) })
                    }
                    className="w-full min-h-[38px] bg-[#000000] border border-[#0d3815] focus:border-[#00ff66] rounded px-2.5 text-[#ffffff] outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-[#4ade80]/70 block">Recall Limit</span>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={policy.maxContextMemories}
                    onChange={(e) =>
                      setPolicy({ ...policy, maxContextMemories: Number(e.target.value) })
                    }
                    className="w-full min-h-[38px] bg-[#000000] border border-[#0d3815] focus:border-[#00ff66] rounded px-2.5 text-[#ffffff] outline-none"
                  />
                </label>
              </div>

              <div className="space-y-2 pt-1">
                {(
                  [
                    ["enforceIdempotency", "Enforce strict idempotency checks (f(f(x)) = f(x))"],
                    ["requireApprovalForMutating", "Require approval gate for mutating MCP tools"],
                    ["allowAutonomousJobEnqueue", "Allow CRITICAL findings to auto-enqueue jobs"],
                    ["memoryAutoCapture", "Auto-capture governance & calibration findings into memory"],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center gap-2.5 text-[11px] text-[#d1fae5] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(policy[key])}
                      onChange={(e) => setPolicy({ ...policy, [key]: e.target.checked })}
                      className="accent-[#00ff66] w-4 h-4 shrink-0"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>

              <button
                type="submit"
                disabled={isSavingPolicy}
                className="w-full min-h-[40px] rounded bg-[#001507] hover:bg-[#002b0e] border border-[#00ff66]/50 text-[#00ff66] font-bold uppercase tracking-wider cursor-pointer disabled:opacity-50"
              >
                {isSavingPolicy ? "Saving Policy..." : "Save Governance Policy"}
              </button>
            </form>
          </div>

          {/* Audit Trigger + Findings + History */}
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-[#020502] border border-[#0d3815] rounded-lg p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase text-[#86efac] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#00ff66]" />
                <span>Run Live AI Governance Audit</span>
              </h3>
              <textarea
                rows={2}
                value={govFocusArea}
                onChange={(e) => setGovFocusArea(e.target.value)}
                placeholder="Describe focus area (e.g., thermal anomalies, pending approvals, stale playbooks)..."
                className="w-full bg-[#000000] border border-[#0d3815] focus:border-[#00ff66] rounded p-2.5 text-xs text-[#ffffff] outline-none placeholder-[#4ade80]/40"
              />
              <button
                type="button"
                disabled={isRunningAudit}
                onClick={() => void handleRunGovernanceAudit()}
                className="min-h-[42px] px-4 rounded bg-[#00ff66] hover:bg-[#39ff14] text-[#000000] font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isRunningAudit ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Play className="w-4 h-4" />
                )}
                <span>{isRunningAudit ? "Auditing Fleet State..." : "Run AI Governance Audit"}</span>
              </button>
            </div>

            {govAuditResult && (
              <div className="bg-[#020502] border border-[#00ff66]/40 rounded-lg p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-[#ffffff]">
                      Compliance: {govAuditResult.complianceScore}/100
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border ${riskBadgeClass(
                        govAuditResult.riskLevel
                      )}`}
                    >
                      {govAuditResult.riskLevel}
                    </span>
                  </div>
                  <div className="text-[10px] text-[#4ade80]/70">
                    Recalled {govAuditResult.memoryIdsUsed.length} memories
                    {govAuditResult.savedMemoryId ? " • Auto-saved to vault" : ""}
                    {govAuditResult.enqueuedJobs.length > 0
                      ? ` • ${govAuditResult.enqueuedJobs.length} job(s) queued`
                      : ""}
                  </div>
                </div>
                <p className="text-xs text-[#d1fae5] leading-relaxed">{govAuditResult.summary}</p>

                <div className="space-y-2.5 pt-1">
                  {govAuditResult.findings.map((f, idx) => (
                    <div
                      key={idx}
                      className="bg-[#000000] border border-[#0d3815] rounded p-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${severityBadgeClass(
                              f.severity
                            )}`}
                          >
                            {f.severity}
                          </span>
                          <span className="font-bold text-[#ffffff]">{f.title}</span>
                          {f.nodeId && (
                            <span className="text-[10px] text-[#86efac]">[{f.nodeId}]</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleQueueFindingJob(f)}
                            className="px-2 py-1 rounded bg-[#001507] hover:bg-[#002b0e] border border-[#0d3815] text-[#00ff66] text-[10px] flex items-center gap-1 cursor-pointer"
                          >
                            <ListChecks className="w-3 h-3" />
                            <span>Queue Fix Job</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSaveFindingMemory(f)}
                            className="px-2 py-1 rounded bg-[#001507] hover:bg-[#002b0e] border border-[#0d3815] text-[#86efac] text-[10px] flex items-center gap-1 cursor-pointer"
                          >
                            <BookmarkPlus className="w-3 h-3" />
                            <span>Save Memory</span>
                          </button>
                        </div>
                      </div>
                      <div className="text-[11px] text-[#4ade80]/80">
                        <span className="text-[#86efac] font-bold">Evidence:</span> {f.evidence}
                      </div>
                      <div className="text-[11px] text-[#d1fae5]">
                        <span className="text-[#00ff66] font-bold">Recommendation:</span>{" "}
                        {f.recommendation}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Recent Diagnostics History */}
            <div className="bg-[#020502] border border-[#0d3815] rounded-lg p-4 space-y-2.5">
              <h3 className="text-xs font-bold uppercase text-[#86efac]">
                Recent Governance Diagnostics ({govDiagnostics.length})
              </h3>
              {govDiagnostics.length === 0 ? (
                <p className="text-[11px] text-[#4ade80]/50">
                  No governance audits recorded yet. Run an audit above to persist results.
                </p>
              ) : (
                <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
                  {govDiagnostics.map((d) => (
                    <div
                      key={d.id}
                      className="bg-[#000000] border border-[#0d3815] rounded p-2.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#d1fae5]">{d.title}</span>
                        <span className="text-[10px] text-[#4ade80]/50 shrink-0">
                          {formatUtcTimestamp(d.createdAt)}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#4ade80]/80">{d.summary}</p>
                      <div className="text-[10px] text-[#4ade80]/50">
                        Memories used: {d.memoryIdsUsed.length}
                        {d.savedMemoryId ? ` • Saved: ${d.savedMemoryId}` : ""}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Scheduled Governance Sweeps, Rotating Backups & Auth Hardening */}
            <div className="bg-[#020502] border border-[#0d3815] rounded-lg p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase text-[#86efac] flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#00ff66]" />
                  <span>Scheduled Governance Sweeps &amp; Rotating Backups</span>
                </h3>
                {authHardening && (
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold border flex items-center gap-1 ${
                      authHardening.authMode === "open_preview"
                        ? "bg-[#2b1f05] text-[#fde047] border-[#713f12]"
                        : "bg-[#002b0e] text-[#39ff14] border-[#00ff66]/40"
                    }`}
                  >
                    <Lock className="w-3 h-3" />
                    <span>
                      Auth: {authHardening.authMode}
                      {authHardening.failClosedEnabled ? " (fail-closed)" : ""}
                    </span>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-[#4ade80]/70 block">Interval (min)</span>
                  <input
                    type="number"
                    min="5"
                    max="1440"
                    value={schedule.intervalMinutes}
                    onChange={(e) =>
                      setSchedule({ ...schedule, intervalMinutes: Number(e.target.value) })
                    }
                    className="w-full min-h-[34px] bg-[#000000] border border-[#0d3815] rounded px-2 text-[#ffffff] outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-[#4ade80]/70 block">Cooldown (min)</span>
                  <input
                    type="number"
                    min="1"
                    max="240"
                    value={schedule.cooldownMinutes}
                    onChange={(e) =>
                      setSchedule({ ...schedule, cooldownMinutes: Number(e.target.value) })
                    }
                    className="w-full min-h-[34px] bg-[#000000] border border-[#0d3815] rounded px-2 text-[#ffffff] outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-[#4ade80]/70 block">Keep Backups</span>
                  <input
                    type="number"
                    min="2"
                    max="30"
                    value={schedule.maxBackups}
                    onChange={(e) =>
                      setSchedule({ ...schedule, maxBackups: Number(e.target.value) })
                    }
                    className="w-full min-h-[34px] bg-[#000000] border border-[#0d3815] rounded px-2 text-[#ffffff] outline-none"
                  />
                </label>
                <div className="space-y-1 flex flex-col justify-end">
                  <label className="flex items-center gap-1.5 text-[10px] text-[#d1fae5] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={schedule.enabled}
                      onChange={(e) => setSchedule({ ...schedule, enabled: e.target.checked })}
                      className="accent-[#00ff66] w-3.5 h-3.5"
                    />
                    <span>Enabled</span>
                  </label>
                  <label className="flex items-center gap-1.5 text-[10px] text-[#d1fae5] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={schedule.dryRunOnly}
                      onChange={(e) => setSchedule({ ...schedule, dryRunOnly: e.target.checked })}
                      className="accent-[#00ff66] w-3.5 h-3.5"
                    />
                    <span>Dry-run only</span>
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isSavingSchedule}
                  onClick={() => void handleSaveSchedule()}
                  className="min-h-[36px] px-3 rounded bg-[#001507] hover:bg-[#002b0e] border border-[#0d3815] text-[#86efac] font-bold cursor-pointer disabled:opacity-50"
                >
                  {isSavingSchedule ? "Saving..." : "Save Schedule"}
                </button>
                <button
                  type="button"
                  disabled={isRunningSweep}
                  onClick={() => void handleRunSweepNow()}
                  className="min-h-[36px] px-3 rounded bg-[#00ff66] hover:bg-[#39ff14] text-[#000000] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{isRunningSweep ? "Sweeping..." : "Run Policy Sweep"}</span>
                </button>
                <button
                  type="button"
                  disabled={isRotatingBackup}
                  onClick={() => void handleRotateBackupNow()}
                  className="min-h-[36px] px-3 rounded bg-[#001507] hover:bg-[#002b0e] border border-[#00ff66]/40 text-[#00ff66] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <HardDriveDownload className="w-3.5 h-3.5" />
                  <span>{isRotatingBackup ? "Snapshotting..." : "Rotate Backup"}</span>
                </button>
              </div>

              {schedule.lastSummary && (
                <div className="text-[11px] text-[#86efac] bg-[#000000] border border-[#0d3815] rounded px-2.5 py-1.5">
                  Last sweep: {schedule.lastSummary}{" "}
                  {schedule.lastRunAt ? `(${formatUtcTimestamp(schedule.lastRunAt)})` : ""}
                </div>
              )}

              {rotatingBackups.length > 0 && (
                <div className="space-y-1 max-h-28 overflow-y-auto">
                  {rotatingBackups.slice(0, 5).map((b) => (
                    <div
                      key={b.filename}
                      className="flex items-center justify-between text-[10px] bg-[#000000] border border-[#0d3815] rounded px-2 py-1"
                    >
                      <span className="text-[#d1fae5] truncate">{b.filename}</span>
                      <a
                        href={`/api/ai/governance/schedule?downloadBackup=${encodeURIComponent(b.filename)}`}
                        className="text-[#00ff66] hover:underline shrink-0 ml-2"
                      >
                        {(b.sizeBytes / 1024).toFixed(1)} KB ↓
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: AI CALIBRATION */}
      {section === "calibration" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 bg-[#020502] border border-[#0d3815] rounded-lg p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase text-[#86efac] flex items-center gap-1.5">
              <Sliders className="w-4 h-4 text-[#00ff66]" />
              <span>Hardware Probe &amp; Calibration Goal</span>
            </h3>

            <label className="space-y-1 block">
              <span className="text-[10px] text-[#4ade80]/70 block">Target Fleet Node (optional)</span>
              <select
                value={calNodeId}
                onChange={(e) => setCalNodeId(e.target.value)}
                className="w-full min-h-[38px] bg-[#000000] border border-[#0d3815] focus:border-[#00ff66] rounded px-2.5 text-[#ffffff] outline-none"
              >
                <option value="">-- Use pasted probe output --</option>
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name} ({n.id} • {n.platform})
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 block">
              <span className="text-[10px] text-[#4ade80]/70 block">
                Raw Probe Output (getprop / uname / /proc/meminfo)
              </span>
              <textarea
                rows={7}
                value={calProbeText}
                onChange={(e) => setCalProbeText(e.target.value)}
                placeholder={`[ro.product.manufacturer]: [samsung]\n[ro.product.model]: [SM-X810]\n[ro.soc.model]: [SM8550-AC]\n[ro.product.cpu.abi]: [arm64-v8a]\nMemTotal: 11732456 kB\ncores=8\nthermal_c=39.2`}
                className="w-full bg-[#000000] border border-[#0d3815] focus:border-[#00ff66] rounded p-2.5 text-[11px] text-[#d1fae5] outline-none placeholder-[#4ade80]/30 font-mono"
              />
            </label>

            <label className="space-y-1 block">
              <span className="text-[10px] text-[#4ade80]/70 block">Optimization Goal</span>
              <input
                type="text"
                value={calGoal}
                onChange={(e) => setCalGoal(e.target.value)}
                className="w-full min-h-[38px] bg-[#000000] border border-[#0d3815] focus:border-[#00ff66] rounded px-2.5 text-[#ffffff] outline-none"
              />
            </label>

            <div className="space-y-1.5 pt-1">
              <label className="flex items-center gap-2 text-[11px] text-[#d1fae5] cursor-pointer">
                <input
                  type="checkbox"
                  checked={calSaveToMemory}
                  onChange={(e) => setCalSaveToMemory(e.target.checked)}
                  className="accent-[#00ff66] w-4 h-4"
                />
                <span>Save calibration profile to persistent Memory Vault</span>
              </label>
              <label className="flex items-center gap-2 text-[11px] text-[#d1fae5] cursor-pointer">
                <input
                  type="checkbox"
                  checked={calRegisterNode}
                  onChange={(e) => setCalRegisterNode(e.target.checked)}
                  className="accent-[#00ff66] w-4 h-4"
                />
                <span>Register / update detected device in Fleet Registry</span>
              </label>
            </div>

            <button
              type="button"
              disabled={isCalibrating}
              onClick={() => void handleRunCalibration()}
              className="w-full min-h-[42px] rounded bg-[#00ff66] hover:bg-[#39ff14] text-[#000000] font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isCalibrating ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>{isCalibrating ? "Calibrating Silicon..." : "Run AI Calibration"}</span>
            </button>
          </div>

          <div className="lg:col-span-7 space-y-4">
            {!calResult ? (
              <div className="bg-[#020502] border border-[#0d3815] rounded-lg p-8 text-center text-[#4ade80]/60 space-y-2">
                <Sliders className="w-8 h-8 mx-auto text-[#0d3815]" />
                <p>Select a fleet node or paste raw hardware probe output to compare deterministic baseline parameters against AI-recommended tuning steps.</p>
              </div>
            ) : (
              <>
                <div className="bg-[#020502] border border-[#00ff66]/40 rounded-lg p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#ffffff]">
                      Profile: {calResult.advisory.recommendedProfile || calResult.baseline.profileLabel}
                    </span>
                    <span className="text-[10px] text-[#4ade80]/70">
                      Recalled {calResult.memoryIdsUsed.length} memories
                      {calResult.savedMemoryId ? " • Saved to vault" : ""}
                    </span>
                  </div>
                  {calResult.advisory.executiveSummary && (
                    <p className="text-xs text-[#d1fae5] leading-relaxed">
                      {calResult.advisory.executiveSummary}
                    </p>
                  )}

                  {/* Baseline vs AI Comparison Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead>
                        <tr className="border-b border-[#0d3815] text-[#4ade80]/70 uppercase text-[10px]">
                          <th className="py-1.5 pr-3">Parameter</th>
                          <th className="py-1.5 pr-3">Deterministic Baseline</th>
                          <th className="py-1.5">AI Recommendation</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#0d3815]/60">
                        <tr>
                          <td className="py-1.5 pr-3 text-[#86efac]">CPU Taskset Mask</td>
                          <td className="py-1.5 pr-3 text-[#d1fae5]">{calResult.baseline.cpuAffinityMask}</td>
                          <td className="py-1.5 text-[#00ff66] font-bold">
                            {calResult.advisory.recommendedTasksetMask || calResult.baseline.cpuAffinityMask}
                          </td>
                        </tr>
                        <tr>
                          <td className="py-1.5 pr-3 text-[#86efac]">Worker Threads</td>
                          <td className="py-1.5 pr-3 text-[#d1fae5]">{calResult.baseline.workerThreads}</td>
                          <td className="py-1.5 text-[#00ff66] font-bold">
                            {calResult.advisory.recommendedThreads ?? calResult.baseline.workerThreads}
                          </td>
                        </tr>
                        <tr>
                          <td className="py-1.5 pr-3 text-[#86efac]">SQLite MMAP (MB)</td>
                          <td className="py-1.5 pr-3 text-[#d1fae5]">{calResult.baseline.sqliteMmapMb}</td>
                          <td className="py-1.5 text-[#00ff66] font-bold">
                            {calResult.advisory.recommendedSqliteMmapMb ?? calResult.baseline.sqliteMmapMb}
                          </td>
                        </tr>
                        <tr>
                          <td className="py-1.5 pr-3 text-[#86efac]">Thermal Ceiling (°C)</td>
                          <td className="py-1.5 pr-3 text-[#d1fae5]">{calResult.baseline.thermalCriticalC}</td>
                          <td className="py-1.5 text-[#00ff66] font-bold">
                            {calResult.advisory.recommendedThermalCeilingC ?? calResult.baseline.thermalCriticalC}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {calResult.advisory.warnings && calResult.advisory.warnings.length > 0 && (
                    <div className="bg-[#2b1f05] border border-[#713f12] rounded p-2.5 space-y-1">
                      <div className="text-[10px] font-bold uppercase text-[#fde047]">Warnings</div>
                      <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-[#fef08a]">
                        {calResult.advisory.warnings.map((w, i) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Copyable Tuning Steps */}
                {calResult.advisory.tuningSteps && calResult.advisory.tuningSteps.length > 0 && (
                  <div className="bg-[#020502] border border-[#0d3815] rounded-lg p-4 space-y-2.5">
                    <h4 className="text-xs font-bold uppercase text-[#86efac]">
                      Recommended Tuning Commands
                    </h4>
                    {calResult.advisory.tuningSteps.map((step, i) => (
                      <div key={i} className="bg-[#000000] border border-[#0d3815] rounded p-3 space-y-1.5">
                        <div className="font-bold text-[#ffffff]">{step.title}</div>
                        <p className="text-[11px] text-[#4ade80]/75">{step.rationale}</p>
                        <div className="flex items-start justify-between gap-2 bg-[#040e06] border border-[#0d3815] rounded p-2">
                          <code className="text-[11px] text-[#00ff66] break-all whitespace-pre-wrap">
                            {step.command}
                          </code>
                          <button
                            type="button"
                            onClick={() => handleCopy(step.command, `cal-step-${i}`)}
                            className="p-1 text-[#4ade80]/70 hover:text-[#00ff66] shrink-0 cursor-pointer"
                            title="Copy command"
                          >
                            {copiedId === `cal-step-${i}` ? (
                              <Check className="w-3.5 h-3.5 text-[#39ff14]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* SECTION 3: AI TROUBLESHOOTER */}
      {section === "troubleshoot" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 bg-[#020502] border border-[#0d3815] rounded-lg p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase text-[#86efac] flex items-center gap-1.5">
              <Stethoscope className="w-4 h-4 text-[#00ff66]" />
              <span>Incident Context &amp; Logs</span>
            </h3>

            <label className="space-y-1 block">
              <span className="text-[10px] text-[#4ade80]/70 block">Target Node (optional)</span>
              <select
                value={tsNodeId}
                onChange={(e) => setTsNodeId(e.target.value)}
                className="w-full min-h-[38px] bg-[#000000] border border-[#0d3815] focus:border-[#00ff66] rounded px-2.5 text-[#ffffff] outline-none"
              >
                <option value="">Fleet-wide</option>
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name} ({n.id})
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 block">
              <span className="text-[10px] text-[#4ade80]/70 block">Symptoms</span>
              <input
                type="text"
                value={tsSymptoms}
                onChange={(e) => setTsSymptoms(e.target.value)}
                placeholder="e.g., WireGuard drops every 4 minutes on cellular CGNAT"
                className="w-full min-h-[38px] bg-[#000000] border border-[#0d3815] focus:border-[#00ff66] rounded px-2.5 text-[#ffffff] outline-none placeholder-[#4ade80]/40"
              />
            </label>

            <label className="space-y-1 block">
              <span className="text-[10px] text-[#4ade80]/70 block">Logs / Error Output</span>
              <textarea
                rows={7}
                value={tsLogs}
                onChange={(e) => setTsLogs(e.target.value)}
                placeholder="Paste dmesg, logcat, wg show, sv status, or job stdout..."
                className="w-full bg-[#000000] border border-[#0d3815] focus:border-[#00ff66] rounded p-2.5 text-[11px] text-[#d1fae5] outline-none placeholder-[#4ade80]/30 font-mono"
              />
            </label>

            <div className="grid grid-cols-2 gap-2 pt-1">
              {(
                [
                  [tsIncludeMemory, setTsIncludeMemory, "Include Memory"],
                  [tsIncludeFleet, setTsIncludeFleet, "Include Fleet"],
                  [tsIncludeJobs, setTsIncludeJobs, "Include Failed Jobs"],
                  [tsIncludeAudit, setTsIncludeAudit, "Include Audit Errors"],
                ] as Array<[boolean, React.Dispatch<React.SetStateAction<boolean>>, string]>
              ).map(([checked, setter, label]) => (
                <label
                  key={label}
                  className="flex items-center gap-2 text-[11px] text-[#d1fae5] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => setter(e.target.checked)}
                    className="accent-[#00ff66] w-3.5 h-3.5"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isTroubleshooting}
                onClick={() => void handleRunTroubleshoot()}
                className="flex-1 min-h-[42px] rounded bg-[#00ff66] hover:bg-[#39ff14] text-[#000000] font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isTroubleshooting ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Play className="w-4 h-4" />
                )}
                <span>{isTroubleshooting ? "Streaming Diagnosis..." : "Diagnose (Streaming)"}</span>
              </button>
              {isTroubleshooting && (
                <button
                  type="button"
                  onClick={() => tsAbortRef.current?.abort()}
                  className="min-h-[42px] px-3 rounded bg-[#2b0909] border border-[#7f1d1d] text-[#fca5a5] font-bold cursor-pointer"
                >
                  Stop
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-7 bg-[#020502] border border-[#0d3815] rounded-lg p-4 flex flex-col space-y-3 min-h-[380px]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#0d3815] pb-2">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-bold uppercase text-[#86efac]">Root-Cause Analysis</h3>
                {tsModelUsed && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#001507] border border-[#0d3815] text-[#4ade80]">
                    {tsModelUsed}
                  </span>
                )}
              </div>
              {tsOutput.trim() && (
                <button
                  type="button"
                  onClick={() => void handleSaveTroubleshootingMemory()}
                  className="min-h-[32px] px-2.5 rounded bg-[#001507] hover:bg-[#002b0e] border border-[#00ff66]/40 text-[#00ff66] text-[10px] font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  <span>Save Resolution to Memory</span>
                </button>
              )}
            </div>

            {tsRecalled.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] text-[#4ade80]/60">Recalled memories:</span>
                {tsRecalled.map((m) => (
                  <span
                    key={m.id}
                    className="px-2 py-0.5 rounded bg-[#001507] border border-[#0d3815] text-[10px] text-[#86efac]"
                  >
                    [{m.category}] {m.title}
                  </span>
                ))}
              </div>
            )}

            <div className="flex-1 bg-[#000000] border border-[#0d3815] rounded p-3 overflow-y-auto space-y-2.5">
              {!tsOutput && !isTroubleshooting ? (
                <p className="text-[11px] text-[#4ade80]/50">
                  Diagnosis output will stream here in real time with grounded root-cause analysis and idempotent recovery commands.
                </p>
              ) : (
                splitCodeBlocks(tsOutput).map((seg, idx) =>
                  seg.type === "code" ? (
                    <div
                      key={idx}
                      className="bg-[#040e06] border border-[#0d3815] rounded p-2.5 space-y-1"
                    >
                      <div className="flex items-center justify-between text-[10px] text-[#4ade80]/60">
                        <span>{seg.lang || "sh"}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(seg.content, `ts-code-${idx}`)}
                          className="flex items-center gap-1 text-[#86efac] hover:text-[#00ff66] cursor-pointer"
                        >
                          {copiedId === `ts-code-${idx}` ? (
                            <>
                              <Check className="w-3 h-3 text-[#39ff14]" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                      <pre className="text-[11px] text-[#00ff66] whitespace-pre-wrap break-words font-mono">
                        {seg.content}
                      </pre>
                    </div>
                  ) : (
                    <div
                      key={idx}
                      className="text-xs text-[#d1fae5] leading-relaxed whitespace-pre-wrap break-words"
                    >
                      {seg.content}
                    </div>
                  )
                )
              )}
              {isTroubleshooting && !tsOutput && (
                <div className="flex items-center gap-2 text-[#86efac] animate-pulse">
                  <Sparkles className="w-4 h-4 text-[#00ff66] animate-spin" />
                  <span>Correlating logs, jobs, audit errors, and persistent memory...</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4: PERSISTENT MEMORY VAULT */}
      {section === "memory" && (
        <div className="space-y-4">
          {/* Toolbar */}
          <div className="bg-[#020502] border border-[#0d3815] rounded-lg p-3 flex flex-col md:flex-row md:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#4ade80]/60 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={memSearch}
                onChange={(e) => setMemSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void loadMemories();
                }}
                placeholder="Search persistent memories (ranked by relevance & pins)..."
                className="w-full min-h-[38px] bg-[#000000] border border-[#0d3815] focus:border-[#00ff66] rounded pl-8 pr-3 text-[#ffffff] outline-none placeholder-[#4ade80]/40"
              />
            </div>

            <select
              value={memCategoryFilter}
              onChange={(e) => {
                const nextCat = e.target.value;
                setMemCategoryFilter(nextCat);
                void loadMemories({ category: nextCat });
              }}
              className="min-h-[38px] bg-[#000000] border border-[#0d3815] focus:border-[#00ff66] rounded px-2.5 text-[#d1fae5] outline-none"
            >
              <option value="all">All Categories</option>
              {AI_MEMORY_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>

            <label className="flex items-center gap-1.5 text-[11px] text-[#d1fae5] px-2 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={memPinnedOnly}
                onChange={(e) => {
                  const next = e.target.checked;
                  setMemPinnedOnly(next);
                  void loadMemories({ pinnedOnly: next });
                }}
                className="accent-[#00ff66] w-3.5 h-3.5"
              />
              <span>Pinned</span>
            </label>

            <button
              type="button"
              onClick={() => void loadMemories()}
              className="min-h-[38px] px-3 rounded bg-[#001507] hover:bg-[#002b0e] border border-[#0d3815] text-[#86efac] cursor-pointer shrink-0"
            >
              Filter
            </button>
            <button
              type="button"
              disabled={isPruningMem}
              onClick={() => void handlePruneMemories()}
              className="min-h-[38px] px-3 rounded bg-[#001507] hover:bg-[#002b0e] border border-[#0d3815] text-[#fde047] cursor-pointer shrink-0 disabled:opacity-50"
            >
              {isPruningMem ? "Pruning..." : "Prune Stale"}
            </button>
            <button
              type="button"
              onClick={handleExportMemories}
              className="min-h-[38px] px-3 rounded bg-[#001507] hover:bg-[#002b0e] border border-[#0d3815] text-[#86efac] flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
            </button>
            <button
              type="button"
              onClick={openCreateMemory}
              className="min-h-[38px] px-3 rounded bg-[#00ff66] hover:bg-[#39ff14] text-[#000000] font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Memory</span>
            </button>
          </div>

          {/* Create / Edit Drawer */}
          {showMemEditor && (
            <form
              onSubmit={handleSaveMemory}
              className="bg-[#020502] border border-[#00ff66]/50 rounded-lg p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase text-[#00ff66]">
                  {editingMemId ? "Edit Persistent Memory" : "Create Persistent Memory"}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowMemEditor(false)}
                  className="text-[#4ade80]/70 hover:text-[#ffffff] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                <label className="space-y-1">
                  <span className="text-[10px] text-[#4ade80]/70 block">Category</span>
                  <select
                    value={memForm.category}
                    onChange={(e) =>
                      setMemForm({ ...memForm, category: e.target.value as AiMemoryCategory })
                    }
                    className="w-full min-h-[38px] bg-[#000000] border border-[#0d3815] rounded px-2.5 text-[#ffffff] outline-none"
                  >
                    {AI_MEMORY_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 md:col-span-2">
                  <span className="text-[10px] text-[#4ade80]/70 block">Title</span>
                  <input
                    type="text"
                    required
                    value={memForm.title}
                    onChange={(e) => setMemForm({ ...memForm, title: e.target.value })}
                    placeholder="Concise, searchable summary..."
                    className="w-full min-h-[38px] bg-[#000000] border border-[#0d3815] focus:border-[#00ff66] rounded px-2.5 text-[#ffffff] outline-none"
                  />
                </label>
              </div>

              <label className="space-y-1 block">
                <span className="text-[10px] text-[#4ade80]/70 block">Content</span>
                <textarea
                  rows={4}
                  required
                  value={memForm.content}
                  onChange={(e) => setMemForm({ ...memForm, content: e.target.value })}
                  placeholder="Exact findings, commands, thresholds, or operational constraints..."
                  className="w-full bg-[#000000] border border-[#0d3815] focus:border-[#00ff66] rounded p-2.5 text-[#d1fae5] outline-none"
                />
              </label>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 items-end">
                <label className="space-y-1 md:col-span-2">
                  <span className="text-[10px] text-[#4ade80]/70 block">Tags (comma-separated)</span>
                  <input
                    type="text"
                    value={memForm.tags}
                    onChange={(e) => setMemForm({ ...memForm, tags: e.target.value })}
                    placeholder="thermal, termux, mtu"
                    className="w-full min-h-[38px] bg-[#000000] border border-[#0d3815] rounded px-2.5 text-[#ffffff] outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-[#4ade80]/70 block">Node ID (optional)</span>
                  <input
                    type="text"
                    value={memForm.nodeId}
                    onChange={(e) => setMemForm({ ...memForm, nodeId: e.target.value })}
                    placeholder="tab-s9-arm64"
                    className="w-full min-h-[38px] bg-[#000000] border border-[#0d3815] rounded px-2.5 text-[#ffffff] outline-none"
                  />
                </label>
              </div>

              {!editingMemId && (
                <label className="space-y-1 block max-w-xs">
                  <span className="text-[10px] text-[#4ade80]/70 block">
                    Auto-expire TTL (days, optional — blank keeps indefinitely)
                  </span>
                  <input
                    type="number"
                    min="1"
                    max="3650"
                    value={memForm.ttlDays}
                    onChange={(e) => setMemForm({ ...memForm, ttlDays: e.target.value })}
                    placeholder="e.g., 30"
                    className="w-full min-h-[36px] bg-[#000000] border border-[#0d3815] rounded px-2.5 text-[#ffffff] outline-none"
                  />
                </label>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="flex items-center gap-2 text-[11px] text-[#d1fae5] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={memForm.pinned}
                    onChange={(e) => setMemForm({ ...memForm, pinned: e.target.checked })}
                    className="accent-[#00ff66] w-4 h-4"
                  />
                  <span>Pin for priority AI context recall</span>
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowMemEditor(false)}
                    className="min-h-[36px] px-3 rounded bg-[#001507] border border-[#0d3815] text-[#86efac] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingMem}
                    className="min-h-[36px] px-4 rounded bg-[#00ff66] hover:bg-[#39ff14] text-[#000000] font-bold cursor-pointer disabled:opacity-50"
                  >
                    {isSavingMem ? "Saving..." : editingMemId ? "Update Memory" : "Save Memory"}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Memory Cards */}
          {memories.length === 0 ? (
            <div className="bg-[#020502] border border-[#0d3815] rounded-lg p-8 text-center text-[#4ade80]/60">
              No persistent memory entries match the current filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {memories.map((entry) => (
                <div
                  key={entry.id}
                  className={`bg-[#020502] border rounded-lg p-3.5 flex flex-col justify-between gap-2.5 ${
                    entry.pinned ? "border-[#00ff66]/50" : "border-[#0d3815]"
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-[#001507] border border-[#0d3815] text-[10px] font-bold text-[#86efac] uppercase">
                          {entry.category.replace("_", " ")}
                        </span>
                        {entry.pinned && (
                          <span className="px-1.5 py-0.5 rounded bg-[#002b0e] border border-[#00ff66]/40 text-[10px] font-bold text-[#39ff14]">
                            PINNED
                          </span>
                        )}
                        {entry.nodeId && (
                          <span className="text-[10px] text-[#4ade80]/70">@{entry.nodeId}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleTogglePin(entry)}
                          className="p-1.5 rounded hover:bg-[#001507] text-[#4ade80]/70 hover:text-[#00ff66] cursor-pointer"
                          title={entry.pinned ? "Unpin" : "Pin"}
                        >
                          {entry.pinned ? (
                            <PinOff className="w-3.5 h-3.5 text-[#39ff14]" />
                          ) : (
                            <Pin className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditMemory(entry)}
                          className="p-1.5 rounded hover:bg-[#001507] text-[#4ade80]/70 hover:text-[#ffffff] cursor-pointer"
                          title="Edit"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteMemory(entry.id)}
                          className="p-1.5 rounded hover:bg-[#2b0909] text-[#4ade80]/70 hover:text-[#fca5a5] cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <h4 className="text-xs font-bold text-[#ffffff]">{entry.title}</h4>
                    <p className="text-[11px] text-[#d1fae5]/90 leading-relaxed whitespace-pre-wrap break-words max-h-40 overflow-y-auto">
                      {entry.content}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-[#0d3815]/70 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#4ade80]/55">
                    <div className="flex flex-wrap items-center gap-1">
                      <span>src:{entry.source}</span>
                      {entry.confidence !== null && (
                        <span>• conf:{Math.round(entry.confidence * 100)}%</span>
                      )}
                      {entry.tags.slice(0, 4).map((tag) => (
                        <span
                          key={tag}
                          className="px-1 py-0.2 rounded bg-[#000000] border border-[#0d3815] text-[#86efac]"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                    <span>{formatUtcTimestamp(entry.updatedAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
