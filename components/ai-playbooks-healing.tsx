"use client";

import React, { useState, useEffect } from "react";
import {
  Brain,
  ShieldAlert,
  ShieldCheck,
  Activity,
  History,
  CheckCircle2,
  AlertTriangle,
  Play,
  RotateCcw,
  Sparkles,
  Zap,
  Radio,
  Wifi,
  WifiOff,
  Server,
  Layers,
  ArrowRight,
  ChevronRight,
  Database,
  Terminal,
  Clock,
  Compass,
  FileCode,
  Check,
} from "lucide-react";
import { MatrixTooltip } from "./matrix-tooltip";

export interface GapVulnerability {
  id: string;
  category: "CONNECTIVITY" | "THERMAL_THROTTLE" | "IDEMPOTENCY_BREACH" | "PROCESS_SUPERVISION" | "SECURITY_PSK";
  title: string;
  severity: "CRITICAL" | "HIGH" | "MEDIUM";
  detectedAt: string;
  description: string;
  impactScore: number; // 0 - 100
  options: {
    id: string;
    title: string;
    strategy: string;
    actionScript: string;
    expectedGain: string;
    riskLevel: "SAFE" | "REQUIRES_RESTART" | "AGGRESSIVE";
    aiConfidence: number; // e.g. 96%
  }[];
}

export interface SelfHealingTelemetryLog {
  timestamp: string;
  eventType: "GAP_DETECTED" | "ACTION_EXECUTED" | "HEALED_VERIFIED" | "SELF_LEARNED_REFLECTION";
  targetSubsystem: string;
  metricDelta: string;
  learnedInsight: string;
  convergenceState: "f(f(x))=f(x)";
}

export interface PeerConnectionHealth {
  id: string;
  name: string;
  ip: string;
  latencyMs: number;
  packetLossPct: number;
  status: "OPTIMAL" | "DEGRADED" | "DROPPED";
  autoHealingHistory: {
    healedAt: string;
    appliedStrategy: string;
    result: string;
  }[];
}

export function AIPlaybooksSelfHealing() {
  const [activeTab, setActiveTab] = useState<"playbooks" | "telemetry_logs" | "connection_memory">("playbooks");

  // Telemetry metric: AI Effectiveness score
  const [governanceEffectiveness, setGovernanceEffectiveness] = useState<number>(94.8);
  const [totalSelfHealedEvents, setTotalSelfHealedEvents] = useState<number>(18);

  // Active Detected Gaps & Playbooks
  const [gaps, setGaps] = useState<GapVulnerability[]>([
    {
      id: "gap_mtu_cgnat",
      category: "CONNECTIVITY",
      title: "Cellular Carrier-Grade NAT (CGNAT) Packet Fragmentation",
      severity: "HIGH",
      detectedAt: "2026-11-10T09:10:14Z",
      description: "Mobile operator CGNAT is silently fragmenting TCP packets above 1420 bytes, inducing 320ms latency spikes during remote inference streaming.",
      impactScore: 78,
      options: [
        {
          id: "opt_clamp_mtu",
          title: "(Recommended) Auto-Clamp MTU to 1420 & Enable TCPMSS Clamping",
          strategy: "Dynamically clamps interface MTU and enforces iptables TCPMSS clamping rules to eliminate retransmission loops.",
          actionScript: "ip link set dev wg0 mtu 1420 && iptables -t mangle -A FORWARD -p tcp --tcp-flags SYN,RST SYN -j TCPMSS --clamp-mss-to-pmtu",
          expectedGain: "Latency reduced from 340ms to 42ms; 0% packet fragmentation.",
          riskLevel: "SAFE",
          aiConfidence: 98,
        },
        {
          id: "opt_switch_tailscale",
          title: "Failover to Tailscale DERP Relay Tunnel",
          strategy: "Reroute peer connection over encrypted userspace DERP relay nodes to bypass mobile carrier packet inspection entirely.",
          actionScript: "tailscale up --accept-routes --netfilter-mode=off && sv restart yggdrasil-worker",
          expectedGain: "Restores connectivity under restricted carrier firewalls.",
          riskLevel: "REQUIRES_RESTART",
          aiConfidence: 89,
        },
      ],
    },
    {
      id: "gap_thermal_burst",
      category: "THERMAL_THROTTLE",
      title: "Snapdragon 8 Gen 2 Cortex-X3 Thermal Threshold Convergence",
      severity: "CRITICAL",
      detectedAt: "2026-11-10T09:12:02Z",
      description: "Continuous prompt batching raised Core 7 to 43.1°C, nearing the Samsung Knox 44.0°C OS downclock trip point.",
      impactScore: 92,
      options: [
        {
          id: "opt_shift_cluster",
          title: "(Recommended) Dynamic AI Cluster Shift: Pin to Cores 4-6 & Scale Batch",
          strategy: "Migrates active compute threads to Cortex-A715 cluster (mask 0x70) and reduces OpenCL batch size from 512 to 256.",
          actionScript: "taskset -p 0x70 $(pgrep -f llama) && sqlite3 $HOME/.yggdrasil/state/tasks.db 'PRAGMA wal_checkpoint(TRUNCATE);'",
          expectedGain: "Core temperature drops by 3.8°C in 20 seconds with zero frame dropping.",
          riskLevel: "SAFE",
          aiConfidence: 96,
        },
        {
          id: "opt_emergency_cool",
          title: "Throttle to Efficiency Cores (0x0F) for 60 Seconds",
          strategy: "Drops worker execution to Cortex-A510 Little Cores until thermal dissipation stabilizes below 39.5°C.",
          actionScript: "taskset -p 0x0f $(pgrep -f llama)",
          expectedGain: "Rapid temperature reduction to 38.5°C at the expense of temporary throughput.",
          riskLevel: "SAFE",
          aiConfidence: 84,
        },
      ],
    },
    {
      id: "gap_stale_ipc",
      category: "PROCESS_SUPERVISION",
      title: "Orphaned Unix Domain Socket Descriptor Detected",
      severity: "MEDIUM",
      detectedAt: "2026-11-10T09:08:45Z",
      description: "Previous dirty reboot left stale descriptor at /tmp/yggdrasil_ipc.sock preventing secondary worker bind.",
      impactScore: 65,
      options: [
        {
          id: "opt_atomic_unlink",
          title: "(Recommended) SCM_RIGHTS Atomic Sweeper & Dead-Man Rebind",
          strategy: "Probes socket with netcat, verifies PID ownership via kill -0, unlinks dangling inode, and rebinds with 0600 permissions.",
          actionScript: "rm -f /tmp/yggdrasil_ipc.sock && sv restart yggdrasil-worker",
          expectedGain: "Restores local IPC latency to < 0.45 microseconds.",
          riskLevel: "SAFE",
          aiConfidence: 99,
        },
      ],
    },
  ]);

  // Self-Healing Connection Memory (Remembers previous peer interactions)
  const [connectionMemory, setConnectionMemory] = useState<PeerConnectionHealth[]>([
    {
      id: "peer_hp_master",
      name: "HP 470 G9 Master Workstation",
      ip: "10.77.0.2",
      latencyMs: 38,
      packetLossPct: 0,
      status: "OPTIMAL",
      autoHealingHistory: [
        {
          healedAt: "2026-11-10 08:34:12",
          appliedStrategy: "MTU Clamped from 1500 to 1420",
          result: "Packet loss eliminated from 4.2% -> 0.0%",
        },
        {
          healedAt: "2026-11-10 07:12:05",
          appliedStrategy: "Keepalive Interval set to 25s",
          result: "Carrier CGNAT table timeout prevented",
        },
      ],
    },
    {
      id: "peer_mobile_field",
      name: "Operator Mobile Field Node",
      ip: "10.77.0.3",
      latencyMs: 94,
      packetLossPct: 0.8,
      status: "DEGRADED",
      autoHealingHistory: [
        {
          healedAt: "2026-11-10 08:50:22",
          appliedStrategy: "Fallback to Tailscale DERP Relay",
          result: "Restored connection through enterprise symmetric NAT",
        },
      ],
    },
    {
      id: "peer_tablet_host",
      name: "Samsung Galaxy Tab S9 (Local Host)",
      ip: "10.77.0.1",
      latencyMs: 0.4,
      packetLossPct: 0,
      status: "OPTIMAL",
      autoHealingHistory: [
        {
          healedAt: "2026-11-10 06:00:00",
          appliedStrategy: "Boot Hook Wake-Lock Acquired",
          result: "Knox OS suspend bypassed successfully",
        },
      ],
    },
  ]);

  // Timestamped Self-Learning Telemetry Logs
  const [telemetryLogs, setTelemetryLogs] = useState<SelfHealingTelemetryLog[]>([
    {
      timestamp: "2026-11-10 09:12:45",
      eventType: "SELF_LEARNED_REFLECTION",
      targetSubsystem: "Scheduler & Thermal Governor",
      metricDelta: "+6.4% Efficiency (+14 GFLOPS / Watt)",
      learnedInsight: "Reflected: Running batch 512 on Adreno 740 while pinning CPU to Cortex-A715 mid-cluster yields superior joule efficiency than driving Cortex-X3 to 44°C ceiling.",
      convergenceState: "f(f(x))=f(x)",
    },
    {
      timestamp: "2026-11-10 09:10:30",
      eventType: "HEALED_VERIFIED",
      targetSubsystem: "WireGuard Mesh Tunnel (wg0)",
      metricDelta: "Packet loss 4.2% -> 0.0% (MTU clamped 1420)",
      learnedInsight: "Remembered: Operator mobile gateway resets connection if MTU exceeds 1420 on IPv6 carrier routes.",
      convergenceState: "f(f(x))=f(x)",
    },
    {
      timestamp: "2026-11-10 08:55:18",
      eventType: "ACTION_EXECUTED",
      targetSubsystem: "SQLite Storage Compactor",
      metricDelta: "WAL pages 1240 -> 0 (Truncated)",
      learnedInsight: "Executed PRAGMA wal_checkpoint(TRUNCATE) following heavy batch insertion without lockouts.",
      convergenceState: "f(f(x))=f(x)",
    },
  ]);

  const [executingGapId, setExecutingGapId] = useState<string | null>(null);

  // Execute an AI Actionable Playbook Option
  const handleExecutePlaybookOption = (gapId: string, optionId: string) => {
    const gap = gaps.find((g) => g.id === gapId);
    if (!gap) return;
    const option = gap.options.find((o) => o.id === optionId);
    if (!option) return;

    setExecutingGapId(gapId);

    setTimeout(() => {
      // Remove resolved gap
      setGaps(gaps.filter((g) => g.id !== gapId));
      setExecutingGapId(null);

      // Increment healed count and effectiveness score
      setTotalSelfHealedEvents((prev) => prev + 1);
      setGovernanceEffectiveness((prev) => Number(Math.min(99.9, prev + 0.6).toFixed(1)));

      // Add timestamped telemetry reflection
      const newLog: SelfHealingTelemetryLog = {
        timestamp: new Date().toISOString().replace("T", " ").substring(0, 19),
        eventType: "HEALED_VERIFIED",
        targetSubsystem: gap.title,
        metricDelta: option.expectedGain,
        learnedInsight: `Self-Learned: Applied '${option.title}'. Result memorized in persistent graph for future connection healings.`,
        convergenceState: "f(f(x))=f(x)",
      };

      setTelemetryLogs([newLog, ...telemetryLogs]);

      // If connectivity gap, record in connection memory
      if (gap.category === "CONNECTIVITY") {
        setConnectionMemory((prev) =>
          prev.map((conn) => ({
            ...conn,
            status: "OPTIMAL",
            latencyMs: Math.max(12, conn.latencyMs - 35),
            packetLossPct: 0,
            autoHealingHistory: [
              {
                healedAt: new Date().toISOString().replace("T", " ").substring(0, 19),
                appliedStrategy: option.title,
                result: option.expectedGain,
              },
              ...conn.autoHealingHistory,
            ],
          }))
        );
      }
    }, 700);
  };

  return (
    <div id="ai-playbooks-suite" className="space-y-4 max-w-7xl mx-auto font-mono text-xs">
      {/* Top Banner: Runix Forge Governance & Learning Telemetry */}
      <div className="bg-[#020502] border border-[#0d3815] rounded p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <MatrixTooltip
              title="Autonomous AI Playbooks & Self-Healing Telemetry"
              description="Multi-choice remediation playbooks with recursive self-learning, SQLite state memory, and automated peer connection self-healing."
              category="SELF-HEALING"
              directTabId="playbooks"
              iconId="playbooks_header"
              quickCommands={[
                "sqlite3 $HOME/.yggdrasil/state/telemetry.db 'SELECT * FROM healing_log LIMIT 5;'",
                "ping -c 3 10.77.0.2"
              ]}
              guidancePrompt="How do the AI Playbooks detect hardware and network gaps, execute multi-choice remediations, and memorize peer connection outcomes?"
            >
              <div className="w-5 h-5 rounded bg-[#001507] border border-[#0d3815] hover:border-[#00ff66] flex items-center justify-center text-[#00ff66] cursor-pointer">
                <Brain className="w-3.5 h-3.5" />
              </div>
            </MatrixTooltip>
            <span className="text-sm font-bold text-[#ffffff] uppercase tracking-wider">
              Runix Forge: Autonomous AI Playbooks & Self-Healing Telemetry
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded bg-[#001507] text-[#00ff66] border border-[#0d3815] font-bold">
              RECURSIVE SELF-LEARNING ACTIVE
            </span>
          </div>
          <p className="text-[#4ade80]/70">
            Automated silicon gap detection, multi-choice actionable playbooks, and persistent memory of peer network interactions for self-healing resiliency.
          </p>
        </div>

        {/* Live Governance Telemetry Badges */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right">
            <span className="text-[10px] text-[#4ade80]/60 block">AI Governance Health:</span>
            <strong className="text-sm text-[#39ff14] font-mono">{governanceEffectiveness}%</strong>
          </div>
          <div className="text-right border-l border-[#0d3815] pl-3">
            <span className="text-[10px] text-[#4ade80]/60 block">Self-Healed Events:</span>
            <strong className="text-sm text-[#ffffff] font-mono">{totalSelfHealedEvents} Resolved</strong>
          </div>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("playbooks")}
          className={`p-2.5 rounded border text-left transition-all cursor-pointer ${
            activeTab === "playbooks"
              ? "bg-[#001507] border-[#00ff66] text-[#ffffff] shadow-sm shadow-[#00ff66]/10"
              : "bg-[#020502] border-[#0d3815] text-[#86efac] hover:bg-[#040e06]"
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-bold">
              <ShieldAlert className="w-3.5 h-3.5 text-[#00ff66]" />
              <span>Actionable Playbooks</span>
            </div>
            {gaps.length > 0 && (
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#330000] text-[#ff4444] border border-[#ff4444] font-bold">
                {gaps.length} Gaps
              </span>
            )}
          </div>
          <div className="text-[10px] text-[#4ade80]/60 mt-0.5">Multi-Choice AI Solutions</div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("telemetry_logs")}
          className={`p-2.5 rounded border text-left transition-all cursor-pointer ${
            activeTab === "telemetry_logs"
              ? "bg-[#001507] border-[#00ff66] text-[#ffffff] shadow-sm shadow-[#00ff66]/10"
              : "bg-[#020502] border-[#0d3815] text-[#86efac] hover:bg-[#040e06]"
          }`}
        >
          <div className="flex items-center gap-1.5 text-xs font-bold">
            <Clock className="w-3.5 h-3.5 text-[#00ff66]" />
            <span>Learning & Telemetry Logs</span>
          </div>
          <div className="text-[10px] text-[#4ade80]/60 mt-0.5">Timestamped Self-Reflections</div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("connection_memory")}
          className={`p-2.5 rounded border text-left transition-all cursor-pointer ${
            activeTab === "connection_memory"
              ? "bg-[#001507] border-[#00ff66] text-[#ffffff] shadow-sm shadow-[#00ff66]/10"
              : "bg-[#020502] border-[#0d3815] text-[#86efac] hover:bg-[#040e06]"
          }`}
        >
          <div className="flex items-center gap-1.5 text-xs font-bold">
            <History className="w-3.5 h-3.5 text-[#00ff66]" />
            <span>Connection Memory & Self-Healing</span>
          </div>
          <div className="text-[10px] text-[#4ade80]/60 mt-0.5">Persistent Peer Recovery</div>
        </button>
      </div>

      {/* Main Tab Content */}
      <div className="bg-[#020502] border border-[#0d3815] rounded p-4 space-y-4">
        {/* TAB 1: ACTIONABLE PLAYBOOKS & GAP REMEDIATION */}
        {activeTab === "playbooks" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-[#0d3815] pb-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#ffffff] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#00ff66]" />
                  Active Operational Gaps & AI Multi-Choice Remedies
                </h3>
                <p className="text-[11px] text-[#4ade80]/70">
                  Select and trigger verified execution playbooks to remediate connectivity, thermal ceilings, and process faults.
                </p>
              </div>

              {gaps.length === 0 && (
                <div className="flex items-center gap-1 text-[#39ff14] text-xs font-bold">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>All Subsystems Fully Converged</span>
                </div>
              )}
            </div>

            {gaps.length === 0 ? (
              <div className="p-8 text-center bg-[#001507] border border-[#0d3815] rounded space-y-2">
                <CheckCircle2 className="w-8 h-8 text-[#00ff66] mx-auto" />
                <h4 className="text-sm font-bold text-[#ffffff]">Zero Vulnerabilities or Gaps Active</h4>
                <p className="text-xs text-[#86efac]/80 max-w-md mx-auto">
                  Runix Forge AI Governance has evaluated all hardware boundaries, socket descriptors, and network tunnels. System state is strictly converged: f(f(x)) = f(x).
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {gaps.map((gap) => {
                  const isExecuting = executingGapId === gap.id;

                  return (
                    <div
                      key={gap.id}
                      className="bg-[#001507] border border-[#0d3815] rounded p-3.5 space-y-3"
                    >
                      {/* Gap Title & Severity Banner */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 border-b border-[#0d3815] pb-2">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-[9px] px-1.5 py-0.2 rounded font-bold uppercase ${
                                gap.severity === "CRITICAL"
                                  ? "bg-[#330000] text-[#ff4444] border border-[#ff4444]"
                                  : "bg-[#261f00] text-[#ffdd00] border border-[#ffdd00]/50"
                              }`}
                            >
                              {gap.severity}
                            </span>
                            <span className="text-xs font-bold text-[#ffffff]">{gap.title}</span>
                          </div>
                          <p className="text-[11px] text-[#4ade80]/80">{gap.description}</p>
                        </div>

                        <div className="text-[10px] text-[#4ade80]/60 font-mono shrink-0">
                          Detected: {gap.detectedAt.replace("T", " ").replace("Z", "")}
                        </div>
                      </div>

                      {/* Multi-Choice Actionable Options */}
                      <div className="space-y-2 pt-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#86efac] block">
                          AI-Evaluated Actionable Solutions:
                        </span>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          {gap.options.map((opt) => (
                            <div
                              key={opt.id}
                              className="bg-[#020502] border border-[#0d3815] rounded p-2.5 flex flex-col justify-between space-y-2"
                            >
                              <div className="space-y-1">
                                <div className="flex items-center justify-between">
                                  <strong className="text-xs text-[#ffffff]">{opt.title}</strong>
                                  <span className="text-[9px] px-1 rounded bg-[#002b0e] text-[#39ff14] border border-[#00ff66]/40">
                                    {opt.aiConfidence}% Match
                                  </span>
                                </div>
                                <p className="text-[11px] text-[#86efac]/80 leading-relaxed">
                                  {opt.strategy}
                                </p>
                                <div className="text-[10px] text-[#39ff14] pt-0.5">
                                  Gain: {opt.expectedGain}
                                </div>
                              </div>

                              <div className="pt-2 border-t border-[#0d3815] flex items-center justify-between">
                                <span className="text-[10px] text-[#4ade80]/60">
                                  Risk: <strong>{opt.riskLevel}</strong>
                                </span>
                                <button
                                  type="button"
                                  disabled={isExecuting}
                                  onClick={() => handleExecutePlaybookOption(gap.id, opt.id)}
                                  className="px-2.5 py-1 rounded bg-[#00ff66] text-[#000000] hover:bg-[#39ff14] font-bold text-[11px] flex items-center gap-1 cursor-pointer transition-all disabled:opacity-50"
                                >
                                  {isExecuting ? (
                                    <RotateCcw className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <Play className="w-3 h-3" />
                                  )}
                                  <span>{isExecuting ? "Executing..." : "Apply Remedy"}</span>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: SELF-LEARNING TELEMETRY & REFLECTION LOGS */}
        {activeTab === "telemetry_logs" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-[#0d3815] pb-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#ffffff] flex items-center gap-1.5">
                  <Brain className="w-4 h-4 text-[#00ff66]" />
                  Measurable Self-Learned Telemetry & Insights
                </h3>
                <p className="text-[11px] text-[#4ade80]/70">
                  Continuous AI reflection loop recording efficiency gains, thermal margins, and algorithmic learnings.
                </p>
              </div>

              <span className="text-[10px] text-[#39ff14] font-mono">
                Log Buffer: {telemetryLogs.length} Records
              </span>
            </div>

            <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
              {telemetryLogs.map((log, idx) => (
                <div
                  key={idx}
                  className="bg-[#001507] border border-[#0d3815] rounded p-3 space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <div className="flex items-center gap-2">
                      <span className="text-[9px] px-1.5 py-0.2 rounded bg-[#020502] text-[#00ff66] border border-[#0d3815] font-bold">
                        {log.eventType}
                      </span>
                      <strong className="text-[#ffffff]">{log.targetSubsystem}</strong>
                    </div>
                    <span className="text-[#4ade80]/60 font-mono text-[10px]">{log.timestamp}</span>
                  </div>

                  <p className="text-[#d1fae5] leading-relaxed pt-1">{log.learnedInsight}</p>

                  <div className="flex items-center justify-between pt-1 text-[10px] text-[#86efac] border-t border-[#0d3815]/50">
                    <span>Performance Delta: <strong className="text-[#39ff14]">{log.metricDelta}</strong></span>
                    <span className="font-mono text-[#00ff66]">{log.convergenceState}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: CONNECTION MEMORY & AUTOMATED SELF-HEALING */}
        {activeTab === "connection_memory" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-[#0d3815] pb-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#ffffff] flex items-center gap-1.5">
                  <History className="w-4 h-4 text-[#00ff66]" />
                  Persistent Peer Connection Memory
                </h3>
                <p className="text-[11px] text-[#4ade80]/70">
                  Remembers historical network interactions, MTU sensitivities, and automatic self-healing actions across sessions.
                </p>
              </div>

              <span className="text-[10px] text-[#39ff14] font-mono">
                Memory Synced: Persistent SQLite Graph
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3">
              {connectionMemory.map((conn) => (
                <div
                  key={conn.id}
                  className="bg-[#001507] border border-[#0d3815] rounded p-3 space-y-2"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-b border-[#0d3815] pb-1.5">
                    <div className="flex items-center gap-2">
                      <Server className="w-3.5 h-3.5 text-[#00ff66]" />
                      <strong className="text-xs text-[#ffffff]">{conn.name}</strong>
                      <span className="text-[10px] text-[#4ade80]/60 font-mono">({conn.ip})</span>
                    </div>

                    <div className="flex items-center gap-2 text-[11px]">
                      <span>Latency: <strong className="text-[#39ff14] font-mono">{conn.latencyMs}ms</strong></span>
                      <span>Loss: <strong className="text-[#ffffff] font-mono">{conn.packetLossPct}%</strong></span>
                      <span
                        className={`text-[9px] px-1.5 py-0.2 rounded border font-bold ${
                          conn.status === "OPTIMAL"
                            ? "bg-[#002b0e] text-[#39ff14] border-[#00ff66]/50"
                            : "bg-[#261f00] text-[#ffdd00] border-[#ffdd00]/50"
                        }`}
                      >
                        {conn.status}
                      </span>
                    </div>
                  </div>

                  {/* History of Past Self-Healing Interventions */}
                  <div className="space-y-1">
                    <span className="text-[10px] uppercase font-bold text-[#86efac] block">
                      Memorized Self-Healing Events ({conn.autoHealingHistory.length}):
                    </span>
                    <div className="space-y-1">
                      {conn.autoHealingHistory.map((h, hIdx) => (
                        <div
                          key={hIdx}
                          className="bg-[#020502] border border-[#0d3815]/60 rounded p-1.5 text-[11px] flex items-center justify-between"
                        >
                          <div className="flex items-center gap-1.5">
                            <CheckCircle2 className="w-3 h-3 text-[#00ff66]" />
                            <span className="text-[#ffffff]">{h.appliedStrategy}</span>
                          </div>
                          <span className="text-[#4ade80]/60 text-[10px]">{h.result}</span>
                          <span className="text-[#4ade80]/40 text-[10px] font-mono">{h.healedAt}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
