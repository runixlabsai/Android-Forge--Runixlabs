"use client";

import React, { useState, useEffect, useCallback, useSyncExternalStore } from "react";
import {
  Activity,
  Check,
  Copy,
  Download,
  HeartPulse,
  KeyRound,
  ListChecks,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Trash2,
  Upload,
  Zap,
  RotateCcw,
} from "lucide-react";
import {
  type AgentJobView,
  type AuditLogView,
  type HealthProbeView,
  type PendingApprovalView,
  type PlaybookActionType,
  type PlaybookMetric,
  type PlaybookOperator,
  type PlaybookRuleView,
  type ScopedTokenPublicView,
  type ScopedTokenRole,
  isAllowedTailscaleTerminalUrl,
} from "@/lib/automation-types";
import { MCP_TOOLS } from "@/lib/mcp-shared";
import {
  type QueuedDispatch,
  clearDeadLetterQueue,
  listOfflineDispatches,
  retryDeadLetterItem,
} from "@/lib/offline-queue";

type OpsSection =
  | "jobs"
  | "playbooks"
  | "security"
  | "terminal"
  | "dlq"
  | "system";

interface OperationsHubPanelProps {
  onFleetChanged?: () => void;
}

export function OperationsHubPanel({ onFleetChanged }: OperationsHubPanelProps) {
  const baseUrl = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "http://127.0.0.1:3000"
  );

  const [section, setSection] = useState<OpsSection>("jobs");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [jobs, setJobs] = useState<AgentJobView[]>([]);
  const [jobForm, setJobForm] = useState({
    nodeId: "*",
    action: "health_probe",
    payloadText: '{"reason":"manual_check"}',
  });

  const [playbooks, setPlaybooks] = useState<PlaybookRuleView[]>([]);
  const [pbForm, setPbForm] = useState({
    name: "",
    metric: "thermalC" as PlaybookMetric,
    operator: ">=" as PlaybookOperator,
    threshold: "43.5",
    actionType: "enqueue_job" as PlaybookActionType,
    jobAction: "thermal_throttle",
    targetNodeId: "*",
    cooldownSec: "300",
  });

  const [tokens, setTokens] = useState<ScopedTokenPublicView[]>([]);
  const [tokenForm, setTokenForm] = useState({
    label: "",
    role: "mcp_client" as ScopedTokenRole,
    expiresInDays: "30",
    allowedTools: ["runix_health_probe", "runix_fleet_status"] as string[],
  });
  const [issuedPlainToken, setIssuedPlainToken] = useState<string | null>(null);

  const [approvals, setApprovals] = useState<PendingApprovalView[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogView[]>([]);
  const [auditFilter, setAuditFilter] = useState<string>("");
  const [health, setHealth] = useState<HealthProbeView | null>(null);
  const [dlqItems, setDlqItems] = useState<QueuedDispatch[]>([]);

  const [terminalUrlInput, setTerminalUrlInput] = useState<string>("");
  const [activeTerminalUrl, setActiveTerminalUrl] = useState<string | null>(null);
  const [terminalError, setTerminalError] = useState<string | null>(null);

  const [backupInput, setBackupInput] = useState<string>("");

  const copyText = (text: string, id: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text);
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const refreshAll = useCallback(async () => {
    try {
      const [jobsRes, pbRes, tokRes, aprRes, audRes, healthRes, offline] = await Promise.all([
        fetch("/api/automation/jobs", { cache: "no-store" }),
        fetch("/api/automation/playbooks", { cache: "no-store" }),
        fetch("/api/automation/tokens", { cache: "no-store" }),
        fetch("/api/automation/approvals", { cache: "no-store" }),
        fetch("/api/automation/audit?limit=80", { cache: "no-store" }),
        fetch("/api/healthz", { cache: "no-store" }),
        listOfflineDispatches(),
      ]);

      if (jobsRes.ok) {
        const d = (await jobsRes.json()) as { jobs?: AgentJobView[] };
        setJobs(Array.isArray(d.jobs) ? d.jobs : []);
      }
      if (pbRes.ok) {
        const d = (await pbRes.json()) as { playbooks?: PlaybookRuleView[] };
        setPlaybooks(Array.isArray(d.playbooks) ? d.playbooks : []);
      }
      if (tokRes.ok) {
        const d = (await tokRes.json()) as { tokens?: ScopedTokenPublicView[] };
        setTokens(Array.isArray(d.tokens) ? d.tokens : []);
      }
      if (aprRes.ok) {
        const d = (await aprRes.json()) as { approvals?: PendingApprovalView[] };
        setApprovals(Array.isArray(d.approvals) ? d.approvals : []);
      }
      if (audRes.ok) {
        const d = (await audRes.json()) as { logs?: AuditLogView[] };
        setAuditLogs(Array.isArray(d.logs) ? d.logs : []);
      }
      if (healthRes.ok) {
        setHealth((await healthRes.json()) as HealthProbeView);
      }
      setDlqItems(offline);
    } catch {
      const offline = await listOfflineDispatches();
      setDlqItems(offline);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      void refreshAll();
    });
    const interval = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      void refreshAll();
    }, 20_000);
    return () => clearInterval(interval);
  }, [refreshAll]);

  const handleEnqueueJob = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setErrorMsg(null);
    let parsedPayload: Record<string, unknown> = {};
    try {
      const raw = JSON.parse(jobForm.payloadText || "{}");
      if (raw && typeof raw === "object" && !Array.isArray(raw)) {
        parsedPayload = raw as Record<string, unknown>;
      }
    } catch {
      setErrorMsg("Job payload must be valid JSON.");
      return;
    }

    const res = await fetch("/api/automation/jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-runix-console": "1" },
      body: JSON.stringify({
        nodeId: jobForm.nodeId.trim() || "*",
        action: jobForm.action.trim(),
        payload: parsedPayload,
        source: "console_ui",
      }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string; job?: AgentJobView };
    if (!res.ok || !data.ok) {
      setErrorMsg(data.error || `HTTP ${res.status}`);
      return;
    }
    setNotice(`Queued job ${data.job?.id} for '${data.job?.nodeId}'.`);
    await refreshAll();
  };

  const handleCompleteJob = async (id: string, status: "completed" | "failed") => {
    const res = await fetch("/api/automation/jobs", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "x-runix-console": "1" },
      body: JSON.stringify({
        id,
        status,
        exitCode: status === "completed" ? 0 : 1,
        stdout:
          status === "completed"
            ? "Simulated completion from Operations Hub."
            : "Simulated failure reported.",
      }),
    });
    if (res.ok) {
      setNotice(`Job ${id} marked ${status}.`);
      await refreshAll();
    }
  };

  const handleCreatePlaybook = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setErrorMsg(null);
    if (!pbForm.name.trim()) {
      setErrorMsg("Enter a playbook name.");
      return;
    }
    const res = await fetch("/api/automation/playbooks", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-runix-console": "1" },
      body: JSON.stringify({
        name: pbForm.name.trim(),
        metric: pbForm.metric,
        operator: pbForm.operator,
        threshold: Number(pbForm.threshold),
        actionType: pbForm.actionType,
        jobAction: pbForm.jobAction.trim() || "health_probe",
        targetNodeId: pbForm.targetNodeId.trim() || "*",
        cooldownSec: Number(pbForm.cooldownSec) || 300,
      }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok || !data.ok) {
      setErrorMsg(data.error || `HTTP ${res.status}`);
      return;
    }
    setPbForm((p) => ({ ...p, name: "" }));
    setNotice("Playbook rule saved.");
    await refreshAll();
  };

  const handleTogglePlaybook = async (pb: PlaybookRuleView) => {
    await fetch("/api/automation/playbooks", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-runix-console": "1" },
      body: JSON.stringify({ ...pb, enabled: !pb.enabled }),
    });
    await refreshAll();
  };

  const handleDeletePlaybook = async (id: string) => {
    await fetch(`/api/automation/playbooks?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: { "x-runix-console": "1" },
    });
    await refreshAll();
  };

  const handleRunPlaybooksNow = async () => {
    setNotice(null);
    const res = await fetch("/api/automation/playbooks", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-runix-console": "1" },
      body: JSON.stringify({ runNow: true }),
    });
    const data = (await res.json()) as { triggeredCount?: number };
    setNotice(`Evaluated playbooks — ${data.triggeredCount ?? 0} trigger(s) fired.`);
    await refreshAll();
  };

  const handleCreateToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setErrorMsg(null);
    setIssuedPlainToken(null);
    if (!tokenForm.label.trim()) {
      setErrorMsg("Enter a label for the new scoped key.");
      return;
    }
    const res = await fetch("/api/automation/tokens", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-runix-console": "1" },
      body: JSON.stringify({
        label: tokenForm.label.trim(),
        role: tokenForm.role,
        expiresInDays: Number(tokenForm.expiresInDays) || 30,
        allowedTools: tokenForm.role === "mcp_client" ? tokenForm.allowedTools : [],
      }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string; token?: string };
    if (!res.ok || !data.ok || !data.token) {
      setErrorMsg(data.error || `HTTP ${res.status}`);
      return;
    }
    setIssuedPlainToken(data.token);
    setTokenForm((t) => ({ ...t, label: "" }));
    setNotice("Scoped token generated. Copy it now — only its SHA-256 hash is stored.");
    await refreshAll();
  };

  const handleRevokeToken = async (id: string) => {
    await fetch(`/api/automation/tokens?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: { "x-runix-console": "1" },
    });
    await refreshAll();
  };

  const handleApprovalDecision = async (id: string, decision: "approve" | "reject") => {
    const res = await fetch("/api/automation/approvals", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-runix-console": "1" },
      body: JSON.stringify({ id, decision }),
    });
    if (res.ok) {
      setNotice(`Approval request ${decision === "approve" ? "approved & executed" : "rejected"}.`);
      await refreshAll();
    }
  };

  const handleAttachTerminal = (e: React.FormEvent) => {
    e.preventDefault();
    setTerminalError(null);
    const check = isAllowedTailscaleTerminalUrl(terminalUrlInput);
    if (!check.valid || !check.normalized) {
      setActiveTerminalUrl(null);
      setTerminalError(check.reason || "Invalid tailnet terminal URL.");
      return;
    }
    setActiveTerminalUrl(check.normalized);
  };

  const handleRestoreBackup = async () => {
    setNotice(null);
    setErrorMsg(null);
    try {
      const parsed = JSON.parse(backupInput);
      const res = await fetch("/api/automation/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-runix-console": "1" },
        body: JSON.stringify(parsed),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        nodesRestored?: number;
        playbooksRestored?: number;
        jobsRestored?: number;
      };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || `HTTP ${res.status}`);
        return;
      }
      setNotice(
        `Restored ${data.nodesRestored ?? 0} nodes, ${data.playbooksRestored ?? 0} playbooks, and ${data.jobsRestored ?? 0} jobs.`
      );
      setBackupInput("");
      await refreshAll();
      onFleetChanged?.();
    } catch {
      setErrorMsg("Backup content must be valid JSON.");
    }
  };

  const pendingApprovalsCount = approvals.filter((a) => a.status === "pending").length;
  const deadLetters = dlqItems.filter((i) => i.status === "dead_letter");
  const filteredLogs = auditLogs.filter((l) => {
    const q = auditFilter.trim().toLowerCase();
    if (!q) return true;
    return (
      l.action.toLowerCase().includes(q) ||
      l.actor.toLowerCase().includes(q) ||
      l.target.toLowerCase().includes(q) ||
      l.detail.toLowerCase().includes(q)
    );
  });

  const agentPollSnippet = `curl -sS "${baseUrl}/api/automation/jobs?nodeId=tab-s9-arm64&claim=1" -H "Authorization: Bearer <scoped_token>"`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "jobs", label: `Jobs Queue (${jobs.length})` },
              { id: "playbooks", label: `Playbooks (${playbooks.length})` },
              { id: "security", label: `Tokens & Approvals${pendingApprovalsCount > 0 ? ` (${pendingApprovalsCount})` : ""}` },
              { id: "terminal", label: "Tailscale Terminal" },
              { id: "dlq", label: `Offline DLQ (${deadLetters.length})` },
              { id: "system", label: "Health, Backup & Audit" },
            ] as Array<{ id: OpsSection; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`min-h-[38px] px-3 rounded border text-xs cursor-pointer transition-colors ${
                section === item.id
                  ? "bg-[#002b0e] border-[#00ff66]/60 text-[#00ff66] font-bold"
                  : "bg-[#020502] border-[#0d3815] text-[#86efac] hover:border-[#00ff66]/40"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void refreshAll()}
          className="min-h-[38px] px-3 rounded border border-[#0d3815] bg-[#040e06] hover:bg-[#001507] text-[11px] text-[#86efac] flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {notice && (
        <div className="p-2.5 rounded border border-[#00ff66]/40 bg-[#001f0a] text-[11px] text-[#86efac] flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#00ff66] shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-2.5 rounded border border-[#b91c1c] bg-[#260000] text-[11px] text-[#fca5a5] flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-[#ef4444] shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {section === "jobs" && (
        <section className="bg-[#020502] border border-[#0d3815] rounded-lg p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#0d3815] pb-2">
            <h3 className="text-xs font-bold text-[#ffffff] flex items-center gap-2">
              <ListChecks className="w-4 h-4 text-[#00ff66]" />
              <span>Pull-Based Bi-Directional Agent Job Queue</span>
            </h3>
            <span className="text-[10px] text-[#4ade80]/75">
              Nodes poll over HTTPS / Tailscale without inbound ports
            </span>
          </div>

          <form onSubmit={handleEnqueueJob} className="grid grid-cols-1 md:grid-cols-4 gap-2">
            <input
              type="text"
              value={jobForm.nodeId}
              onChange={(e) => setJobForm((f) => ({ ...f, nodeId: e.target.value }))}
              placeholder="Node ID or *"
              className="min-h-[40px] px-3 rounded border border-[#0d3815] bg-[#000000] text-xs text-[#ffffff]"
            />
            <input
              type="text"
              value={jobForm.action}
              onChange={(e) => setJobForm((f) => ({ ...f, action: e.target.value }))}
              placeholder="Action (e.g. thermal_throttle)"
              className="min-h-[40px] px-3 rounded border border-[#0d3815] bg-[#000000] text-xs text-[#ffffff]"
            />
            <input
              type="text"
              value={jobForm.payloadText}
              onChange={(e) => setJobForm((f) => ({ ...f, payloadText: e.target.value }))}
              placeholder='{"key":"value"}'
              className="min-h-[40px] px-3 rounded border border-[#0d3815] bg-[#000000] text-xs text-[#d1fae5]"
            />
            <button
              type="submit"
              className="min-h-[40px] px-4 rounded bg-[#00ff66] hover:bg-[#39ff14] text-[#000000] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Enqueue Job</span>
            </button>
          </form>

          <div className="p-2.5 rounded border border-[#0d3815] bg-[#000000] space-y-1">
            <div className="flex items-center justify-between text-[10px] text-[#4ade80]/75">
              <span>Termux Agent Poll Command</span>
              <button
                type="button"
                onClick={() => copyText(agentPollSnippet, "poll_cmd")}
                className="text-[#00ff66] flex items-center gap-1 cursor-pointer"
              >
                {copiedId === "poll_cmd" ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copiedId === "poll_cmd" ? "Copied" : "Copy"}</span>
              </button>
            </div>
            <pre className="text-[11px] text-[#d1fae5] overflow-x-auto select-text">{agentPollSnippet}</pre>
          </div>

          <div className="space-y-2">
            {jobs.length === 0 ? (
              <p className="text-xs text-[#4ade80]/60">No jobs queued yet.</p>
            ) : (
              jobs.map((job) => (
                <div
                  key={job.id}
                  className="p-3 rounded border border-[#0d3815] bg-[#040e06] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[#ffffff]">{job.action}</span>
                      <span className="text-[#86efac]">target: {job.nodeId}</span>
                      <span
                        className={
                          job.status === "completed"
                            ? "text-[#39ff14]"
                            : job.status === "dead_letter" || job.status === "failed"
                            ? "text-[#fca5a5]"
                            : "text-[#fde68a]"
                        }
                      >
                        [{job.status}]
                      </span>
                    </div>
                    <div className="text-[#4ade80]/70 truncate">
                      {job.id} · attempts {job.attempts}/{job.maxAttempts} · source {job.source}
                    </div>
                    {job.stdout && <div className="text-[#d1fae5] truncate">stdout: {job.stdout}</div>}
                  </div>
                  {(job.status === "queued" || job.status === "running") && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleCompleteJob(job.id, "completed")}
                        className="min-h-[32px] px-2.5 rounded border border-[#00ff66]/50 text-[#00ff66] cursor-pointer"
                      >
                        Mark Done
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCompleteJob(job.id, "failed")}
                        className="min-h-[32px] px-2.5 rounded border border-[#b91c1c] text-[#fca5a5] cursor-pointer"
                      >
                        Fail
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {section === "playbooks" && (
        <section className="bg-[#020502] border border-[#0d3815] rounded-lg p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#0d3815] pb-2">
            <h3 className="text-xs font-bold text-[#ffffff] flex items-center gap-2">
              <Zap className="w-4 h-4 text-[#00ff66]" />
              <span>Automated Self-Healing Playbooks</span>
            </h3>
            <button
              type="button"
              onClick={() => void handleRunPlaybooksNow()}
              className="min-h-[34px] px-3 rounded bg-[#002b0e] border border-[#00ff66]/50 text-[#00ff66] font-bold text-[11px] cursor-pointer"
            >
              Evaluate Now
            </button>
          </div>

          <form onSubmit={handleCreatePlaybook} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <input
              type="text"
              value={pbForm.name}
              onChange={(e) => setPbForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Rule name (e.g. High Temp Throttle)"
              className="min-h-[40px] px-3 rounded border border-[#0d3815] bg-[#000000] text-xs text-[#ffffff] lg:col-span-2"
            />
            <select
              value={pbForm.metric}
              onChange={(e) => setPbForm((f) => ({ ...f, metric: e.target.value as PlaybookMetric }))}
              className="min-h-[40px] px-3 rounded border border-[#0d3815] bg-[#000000] text-xs text-[#ffffff]"
            >
              <option value="thermalC">Thermal (°C)</option>
              <option value="batteryPercent">Battery (%)</option>
              <option value="offlineSec">Offline (sec)</option>
            </select>
            <div className="flex gap-1.5">
              <select
                value={pbForm.operator}
                onChange={(e) => setPbForm((f) => ({ ...f, operator: e.target.value as PlaybookOperator }))}
                className="w-16 min-h-[40px] px-2 rounded border border-[#0d3815] bg-[#000000] text-xs text-[#ffffff]"
              >
                <option value=">=">&gt;=</option>
                <option value="<=">&lt;=</option>
              </select>
              <input
                type="number"
                step="0.5"
                value={pbForm.threshold}
                onChange={(e) => setPbForm((f) => ({ ...f, threshold: e.target.value }))}
                className="flex-1 min-w-0 min-h-[40px] px-2.5 rounded border border-[#0d3815] bg-[#000000] text-xs text-[#ffffff]"
              />
            </div>
            <input
              type="text"
              value={pbForm.jobAction}
              onChange={(e) => setPbForm((f) => ({ ...f, jobAction: e.target.value }))}
              placeholder="Job action"
              className="min-h-[40px] px-3 rounded border border-[#0d3815] bg-[#000000] text-xs text-[#ffffff]"
            />
            <input
              type="text"
              value={pbForm.targetNodeId}
              onChange={(e) => setPbForm((f) => ({ ...f, targetNodeId: e.target.value }))}
              placeholder="Target node (*)"
              className="min-h-[40px] px-3 rounded border border-[#0d3815] bg-[#000000] text-xs text-[#ffffff]"
            />
            <input
              type="number"
              value={pbForm.cooldownSec}
              onChange={(e) => setPbForm((f) => ({ ...f, cooldownSec: e.target.value }))}
              placeholder="Cooldown (s)"
              className="min-h-[40px] px-3 rounded border border-[#0d3815] bg-[#000000] text-xs text-[#ffffff]"
            />
            <button
              type="submit"
              className="min-h-[40px] px-4 rounded bg-[#00ff66] hover:bg-[#39ff14] text-[#000000] font-bold text-xs cursor-pointer"
            >
              Add Playbook
            </button>
          </form>

          <div className="space-y-2">
            {playbooks.map((pb) => (
              <div
                key={pb.id}
                className="p-3 rounded border border-[#0d3815] bg-[#040e06] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]"
              >
                <div className="space-y-0.5">
                  <div className="font-bold text-[#ffffff] flex items-center gap-2">
                    <span>{pb.name}</span>
                    <span className={pb.enabled ? "text-[#39ff14]" : "text-[#4ade80]/50"}>
                      {pb.enabled ? "Active" : "Paused"}
                    </span>
                  </div>
                  <div className="text-[#86efac]">
                    IF {pb.metric} {pb.operator} {pb.threshold} (node: {pb.targetNodeId}) → {pb.actionType}: {pb.jobAction} · cooldown {pb.cooldownSec}s
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleTogglePlaybook(pb)}
                    className="min-h-[32px] px-2.5 rounded border border-[#0d3815] text-[#86efac] cursor-pointer"
                  >
                    {pb.enabled ? "Pause" : "Enable"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeletePlaybook(pb.id)}
                    aria-label={`Delete playbook ${pb.name}`}
                    className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded border border-[#0d3815] text-[#fca5a5] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {section === "security" && (
        <div className="space-y-4">
          <section className="bg-[#020502] border border-[#0d3815] rounded-lg p-4 space-y-3">
            <h3 className="text-xs font-bold text-[#ffffff] flex items-center gap-2 border-b border-[#0d3815] pb-2">
              <KeyRound className="w-4 h-4 text-[#00ff66]" />
              <span>Scoped Device &amp; MCP Tokens (SHA-256 Hashed)</span>
            </h3>

            <form onSubmit={handleCreateToken} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={tokenForm.label}
                  onChange={(e) => setTokenForm((t) => ({ ...t, label: e.target.value }))}
                  placeholder="Key label (e.g. Tab S9 Agent)"
                  className="min-h-[40px] px-3 rounded border border-[#0d3815] bg-[#000000] text-xs text-[#ffffff]"
                />
                <select
                  value={tokenForm.role}
                  onChange={(e) => setTokenForm((t) => ({ ...t, role: e.target.value as ScopedTokenRole }))}
                  className="min-h-[40px] px-3 rounded border border-[#0d3815] bg-[#000000] text-xs text-[#ffffff]"
                >
                  <option value="mcp_client">MCP Client (allowlisted &amp; gated)</option>
                  <option value="edge_agent">Edge Agent (Termux/Tasker)</option>
                  <option value="operator">Operator (full access)</option>
                </select>
                <input
                  type="number"
                  value={tokenForm.expiresInDays}
                  onChange={(e) => setTokenForm((t) => ({ ...t, expiresInDays: e.target.value }))}
                  placeholder="Expiry days (0 = never)"
                  className="min-h-[40px] px-3 rounded border border-[#0d3815] bg-[#000000] text-xs text-[#ffffff]"
                />
              </div>

              {tokenForm.role === "mcp_client" && (
                <div className="space-y-1.5">
                  <div className="text-[10px] text-[#86efac]">Allowed MCP Tools</div>
                  <div className="flex flex-wrap gap-1.5">
                    {MCP_TOOLS.map((tool) => {
                      const checked = tokenForm.allowedTools.includes(tool.name);
                      return (
                        <button
                          key={tool.name}
                          type="button"
                          onClick={() =>
                            setTokenForm((t) => ({
                              ...t,
                              allowedTools: checked
                                ? t.allowedTools.filter((n) => n !== tool.name)
                                : [...t.allowedTools, tool.name],
                            }))
                          }
                          className={`px-2 py-1 rounded border text-[10px] cursor-pointer ${
                            checked
                              ? "bg-[#002b0e] border-[#00ff66]/60 text-[#00ff66]"
                              : "bg-[#000000] border-[#0d3815] text-[#4ade80]/70"
                          }`}
                        >
                          {tool.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                type="submit"
                className="min-h-[40px] px-4 rounded bg-[#00ff66] hover:bg-[#39ff14] text-[#000000] font-bold text-xs cursor-pointer"
              >
                Mint Scoped Token
              </button>
            </form>

            {issuedPlainToken && (
              <div className="p-3 rounded border border-[#ffdd00]/60 bg-[#261f00] space-y-1.5">
                <div className="text-[11px] font-bold text-[#fde68a]">
                  Copy now — this plaintext key will not be shown again:
                </div>
                <div className="flex items-center gap-2">
                  <code className="flex-1 p-2 rounded bg-[#000000] text-[#00ff66] text-[11px] break-all select-all">
                    {issuedPlainToken}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyText(issuedPlainToken, "new_tok")}
                    className="min-h-[38px] px-3 rounded bg-[#ffdd00] text-[#000000] font-bold text-xs cursor-pointer shrink-0"
                  >
                    {copiedId === "new_tok" ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-1.5 pt-2 border-t border-[#0d3815]/60">
              {tokens.length === 0 ? (
                <p className="text-xs text-[#4ade80]/60">No scoped tokens created yet.</p>
              ) : (
                tokens.map((tok) => (
                  <div
                    key={tok.id}
                    className="p-2.5 rounded border border-[#0d3815] bg-[#040e06] flex flex-wrap items-center justify-between gap-2 text-[11px]"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-bold text-[#ffffff]">
                        {tok.label}{" "}
                        <span className="text-[#4ade80]/70 font-normal">({tok.prefix}…)</span>
                      </div>
                      <div className="text-[#86efac]">
                        role: {tok.role}
                        {tok.allowedTools.length > 0 ? ` · ${tok.allowedTools.length} tool(s)` : ""}
                        {tok.revokedAt ? " · REVOKED" : ""}
                      </div>
                    </div>
                    {!tok.revokedAt && (
                      <button
                        type="button"
                        onClick={() => void handleRevokeToken(tok.id)}
                        className="min-h-[32px] px-3 rounded border border-[#b91c1c] text-[#fca5a5] cursor-pointer"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="bg-[#020502] border border-[#0d3815] rounded-lg p-4 space-y-3">
            <h3 className="text-xs font-bold text-[#ffffff] flex items-center gap-2 border-b border-[#0d3815] pb-2">
              <ShieldAlert className="w-4 h-4 text-[#ffdd00]" />
              <span>MCP Sensitive-Action Approval Queue ({pendingApprovalsCount} pending)</span>
            </h3>
            {approvals.length === 0 ? (
              <p className="text-xs text-[#4ade80]/60">
                Calls to mutating MCP tools from restricted MCP client tokens wait here for approval.
              </p>
            ) : (
              <div className="space-y-2">
                {approvals.map((apr) => (
                  <div
                    key={apr.id}
                    className="p-3 rounded border border-[#0d3815] bg-[#040e06] space-y-1.5 text-[11px]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#ffffff]">
                        {apr.toolName} · <span className="text-[#86efac]">{apr.requestedBy}</span>
                      </span>
                      <span className={apr.status === "approved" ? "text-[#39ff14]" : apr.status === "rejected" ? "text-[#fca5a5]" : "text-[#fde68a]"}>
                        {apr.status}
                      </span>
                    </div>
                    <pre className="p-2 rounded bg-[#000000] text-[#86efac] overflow-x-auto max-h-24">
                      {JSON.stringify(apr.arguments, null, 2)}
                    </pre>
                    {apr.status === "pending" && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void handleApprovalDecision(apr.id, "approve")}
                          className="min-h-[32px] px-3 rounded bg-[#00ff66] text-[#000000] font-bold cursor-pointer"
                        >
                          Approve &amp; Run
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleApprovalDecision(apr.id, "reject")}
                          className="min-h-[32px] px-3 rounded border border-[#b91c1c] text-[#fca5a5] cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {section === "terminal" && (
        <section className="bg-[#020502] border border-[#0d3815] rounded-lg p-4 space-y-3">
          <div className="border-b border-[#0d3815] pb-2">
            <h3 className="text-xs font-bold text-[#ffffff] flex items-center gap-2">
              <Terminal className="w-4 h-4 text-[#00ff66]" />
              <span>Live Tailscale Terminal View (ttyd)</span>
            </h3>
            <p className="text-[11px] text-[#4ade80]/80 mt-0.5">
              Connect only to a private Tailscale terminal (https://*.ts.net or http(s)://100.64.0.0/10).
            </p>
          </div>

          <form onSubmit={handleAttachTerminal} className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={terminalUrlInput}
              onChange={(e) => setTerminalUrlInput(e.target.value)}
              placeholder="https://tab-s9.your-tailnet.ts.net:8443"
              className="flex-1 min-h-[42px] px-3 rounded border border-[#0d3815] bg-[#000000] text-xs text-[#ffffff]"
            />
            <button
              type="submit"
              className="min-h-[42px] px-4 rounded bg-[#00ff66] hover:bg-[#39ff14] text-[#000000] font-bold text-xs cursor-pointer"
            >
              Connect Terminal
            </button>
          </form>

          {terminalError && (
            <div className="p-2.5 rounded border border-[#b91c1c] bg-[#260000] text-[11px] text-[#fca5a5]">
              {terminalError}
            </div>
          )}

          {activeTerminalUrl && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[#86efac]">
                <span className="truncate">Connected target: {activeTerminalUrl}</span>
                <button
                  type="button"
                  onClick={() => setActiveTerminalUrl(null)}
                  className="text-[#fca5a5] underline cursor-pointer shrink-0"
                >
                  Disconnect
                </button>
              </div>
              <iframe
                src={activeTerminalUrl}
                title="Tailscale ttyd live terminal"
                sandbox="allow-scripts allow-same-origin allow-forms"
                className="w-full h-[380px] rounded border border-[#0d3815] bg-[#000000]"
              />
            </div>
          )}
        </section>
      )}

      {section === "dlq" && (
        <section className="bg-[#020502] border border-[#0d3815] rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#0d3815] pb-2">
            <h3 className="text-xs font-bold text-[#ffffff] flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-[#00ff66]" />
              <span>Offline Dispatch Queue &amp; Dead-Letter Queue</span>
            </h3>
            {deadLetters.length > 0 && (
              <button
                type="button"
                onClick={async () => {
                  await clearDeadLetterQueue();
                  await refreshAll();
                }}
                className="min-h-[34px] px-3 rounded border border-[#b91c1c] text-[#fca5a5] text-[11px] cursor-pointer"
              >
                Clear DLQ ({deadLetters.length})
              </button>
            )}
          </div>
          {dlqItems.length === 0 ? (
            <p className="text-xs text-[#4ade80]/60">No queued or dead-lettered offline dispatches.</p>
          ) : (
            <div className="space-y-2">
              {dlqItems.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded border border-[#0d3815] bg-[#040e06] flex flex-wrap items-center justify-between gap-2 text-[11px]"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-bold text-[#ffffff]">
                      {item.action}{" "}
                      <span className={item.status === "dead_letter" ? "text-[#fca5a5]" : "text-[#fde68a]"}>
                        [{item.status}]
                      </span>
                    </div>
                    <div className="text-[#86efac]">
                      attempts {item.attempts}/{item.maxAttempts}
                      {item.lastError ? ` · last error: ${item.lastError}` : ""}
                    </div>
                  </div>
                  {item.status === "dead_letter" && (
                    <button
                      type="button"
                      onClick={async () => {
                        await retryDeadLetterItem(item.id);
                        await refreshAll();
                      }}
                      className="min-h-[32px] px-3 rounded bg-[#002b0e] border border-[#00ff66]/50 text-[#00ff66] cursor-pointer"
                    >
                      Retry
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {section === "system" && (
        <div className="space-y-4">
          <section className="bg-[#020502] border border-[#0d3815] rounded-lg p-4 space-y-3">
            <h3 className="text-xs font-bold text-[#ffffff] flex items-center gap-2 border-b border-[#0d3815] pb-2">
              <HeartPulse className="w-4 h-4 text-[#00ff66]" />
              <span>Service Health &amp; Backup / Restore</span>
            </h3>
            {health && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div className="p-2.5 rounded border border-[#0d3815] bg-[#040e06]">
                  <div className="text-[#4ade80]/65 text-[10px]">Storage</div>
                  <div className="font-bold text-[#39ff14]">
                    {health.storageMode} ({health.storageWritable ? "writable" : "memory"})
                  </div>
                </div>
                <div className="p-2.5 rounded border border-[#0d3815] bg-[#040e06]">
                  <div className="text-[#4ade80]/65 text-[10px]">Latency / Auth</div>
                  <div className="font-bold text-[#ffffff]">
                    {health.latencyMs}ms · {health.authMode}
                  </div>
                </div>
                <div className="p-2.5 rounded border border-[#0d3815] bg-[#040e06]">
                  <div className="text-[#4ade80]/65 text-[10px]">Jobs / Tokens</div>
                  <div className="font-bold text-[#ffffff] tabular-nums">
                    {health.stats.queuedJobsCount} queued · {health.stats.activeTokensCount} keys
                  </div>
                </div>
                <div className="p-2.5 rounded border border-[#0d3815] bg-[#040e06]">
                  <div className="text-[#4ade80]/65 text-[10px]">Gemini / Push</div>
                  <div className="font-bold text-[#86efac]">
                    AI: {health.geminiConfigured ? "ready" : "unset"} · Push: {health.vapidConfigured ? "ready" : "unset"}
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <a
                href="/api/automation/backup"
                className="min-h-[38px] px-4 rounded bg-[#002b0e] border border-[#00ff66]/50 text-[#00ff66] font-bold text-xs flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Backup JSON (No Secret Hashes)</span>
              </a>
            </div>

            <div className="space-y-2 pt-2 border-t border-[#0d3815]/60">
              <textarea
                rows={4}
                value={backupInput}
                onChange={(e) => setBackupInput(e.target.value)}
                placeholder="Paste a Runix Forge backup JSON snapshot to merge/restore nodes, playbooks, jobs, and alert rules..."
                className="w-full p-2.5 rounded border border-[#0d3815] bg-[#000000] text-[11px] text-[#d1fae5]"
              />
              <button
                type="button"
                onClick={() => void handleRestoreBackup()}
                disabled={!backupInput.trim()}
                className="min-h-[38px] px-4 rounded bg-[#040e06] border border-[#0d3815] hover:border-[#00ff66]/50 disabled:opacity-50 text-[#00ff66] text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Restore Snapshot</span>
              </button>
            </div>
          </section>

          <section className="bg-[#020502] border border-[#0d3815] rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#0d3815] pb-2">
              <h3 className="text-xs font-bold text-[#ffffff] flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#00ff66]" />
                <span>Append-Only Audit Log ({filteredLogs.length})</span>
              </h3>
              <input
                type="text"
                value={auditFilter}
                onChange={(e) => setAuditFilter(e.target.value)}
                placeholder="Filter actor/action/target..."
                className="min-h-[34px] px-2.5 rounded border border-[#0d3815] bg-[#000000] text-[11px] text-[#d1fae5]"
              />
            </div>

            <div className="max-h-72 overflow-auto space-y-1.5">
              {filteredLogs.length === 0 ? (
                <p className="text-xs text-[#4ade80]/60">No audit entries yet.</p>
              ) : (
                filteredLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-2 rounded border border-[#0d3815]/70 bg-[#040e06] text-[11px] flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                  >
                    <div className="min-w-0 truncate">
                      <span
                        className={
                          log.status === "ok"
                            ? "text-[#39ff14]"
                            : log.status === "denied"
                            ? "text-[#fde68a]"
                            : "text-[#fca5a5]"
                        }
                      >
                        [{log.status}]
                      </span>{" "}
                      <span className="font-bold text-[#ffffff]">{log.action}</span>{" "}
                      <span className="text-[#86efac]">{log.actor} → {log.target}</span>
                      <div className="text-[#4ade80]/70 truncate">{log.detail}</div>
                    </div>
                    <span className="text-[10px] text-[#4ade80]/55 shrink-0 tabular-nums">
                      {log.ts.replace("T", " ").slice(0, 19)} UTC
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
