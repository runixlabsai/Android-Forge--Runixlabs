"use client";

import React, { useState } from "react";
import { CheckCircle2, Clock, ShieldCheck, ArrowRight, Terminal, RefreshCw, AlertCircle, Copy, Check } from "lucide-react";
import { MatrixTooltip } from "./matrix-tooltip";

export interface PlanPhase {
  id: string;
  name: string;
  target: string;
  status: "converged" | "in_progress" | "staged" | "pending";
  description: string;
  verificationCommand: string;
  tasks: {
    id: string;
    title: string;
    targetPath: string;
    idempotentVerification: string;
    status: "converged" | "staged" | "pending";
  }[];
}

export function PlanView() {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const phases: PlanPhase[] = [
    {
      id: "phase-1",
      name: "Phase 1: Bootstrapping & Init Supervision",
      target: "Samsung Galaxy Tab S9 (ARM64 Termux)",
      status: "converged",
      description: "Zero-touch boot orchestrator, runit service hierarchy, and process lifecycle with automatic wake-lock acquisition.",
      verificationCommand: "sv status yggdrasil-worker && termux-wake-lock",
      tasks: [
        {
          id: "task-1-1",
          title: "Termux:Boot Startup Hook",
          targetPath: "~/.termux/boot/01_yggdrasil_boot.sh",
          idempotentVerification: "Executes in headless tmux, clears dead sockets, idempotent run-check",
          status: "converged",
        },
        {
          id: "task-1-2",
          title: "Runit Worker Daemon with Wake-Lock",
          targetPath: "$PREFIX/var/service/yggdrasil-worker/run",
          idempotentVerification: "Acquires lock, traps SIGTERM/SIGINT/SIGHUP, logs to svlogd",
          status: "converged",
        },
      ],
    },
    {
      id: "phase-2",
      name: "Phase 2: Snapdragon 8 Gen 2 Edge AI Daemon",
      target: "Snapdragon 8 Gen 2 (NEON + dotprod)",
      status: "converged",
      description: "Low-latency GGUF inference via native ARM64 llama.cpp daemon with dynamic DeX docked/battery governor over Unix Domain Socket.",
      verificationCommand: "nc -U /tmp/llama_edge.sock <<< '{\"action\": \"ping\"}'",
      tasks: [
        {
          id: "task-2-1",
          title: "Native ARM64 llama.cpp Daemon",
          targetPath: "$HOME/.yggdrasil/bin/llama_edge_daemon.sh",
          idempotentVerification: "Checks termux-battery-status: 8 threads on DeX, 4 threads on battery",
          status: "converged",
        },
        {
          id: "task-2-2",
          title: "Unix Domain Socket IPC Protocol",
          targetPath: "/tmp/llama_edge.sock",
          idempotentVerification: "Atomic unlink of stale sockets on startup, non-blocking select",
          status: "converged",
        },
      ],
    },
    {
      id: "phase-3",
      name: "Phase 3: SQLite WAL & Memory-Mapped Storage",
      target: "Universal POSIX / Dual-Target",
      status: "converged",
      description: "Embedded SQLite queue engine operating in WAL mode with 256MB memory mapping and deterministic deduplication keys.",
      verificationCommand: "sqlite3 $HOME/.yggdrasil/state/tasks.db 'PRAGMA journal_mode; PRAGMA mmap_size;'",
      tasks: [
        {
          id: "task-3-1",
          title: "SQLite WAL Schema Migration",
          targetPath: "$HOME/.yggdrasil/state/schema.sql",
          idempotentVerification: "CREATE TABLE IF NOT EXISTS with idempotency_key TEXT UNIQUE",
          status: "converged",
        },
        {
          id: "task-3-2",
          title: "Async Task Broker Daemon",
          targetPath: "$HOME/.yggdrasil/bin/sqlite_task_broker.py",
          idempotentVerification: "PRAGMA mmap_size = 268435456; Zero stand-alone database daemons",
          status: "converged",
        },
      ],
    },
    {
      id: "phase-4",
      name: "Phase 4: Grey_Matrix Quarantine Pipeline",
      target: "Grey_Matrix Quarantine Stage",
      status: "staged",
      description: "Self-extracting deployment wrapper with SHA-256 integrity verification, pre-flight syntax verification, and atomic promotion.",
      verificationCommand: "bash $HOME/.yggdrasil/quarantine/stage_worker.sh --verify",
      tasks: [
        {
          id: "task-4-1",
          title: "Self-Extracting Quarantine Stager",
          targetPath: "$HOME/.yggdrasil/quarantine/stage_worker.sh",
          idempotentVerification: "Embedded base64 payload, non-destructive syntax check (bash -n / py_compile)",
          status: "staged",
        },
        {
          id: "task-4-2",
          title: "Atomic Promotion Swapper",
          targetPath: "$HOME/.yggdrasil/bin/worker.sh",
          idempotentVerification: "mktemp atomic swap, f(f(x)) = f(x) verified",
          status: "staged",
        },
      ],
    },
  ];

  return (
    <div id="plan-view-module" className="space-y-4">
      {/* Header */}
      <div className="bg-[#020502] border border-[#0d3815] rounded-md p-3.5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded bg-[#001507] border border-[#0d3815] flex items-center justify-center text-[#00ff66]">
            <Terminal className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#ffffff]">
                PlanView
              </h3>
              <span className="text-[10px] px-2 py-0.2 rounded bg-[#001507] text-[#00ff66] border border-[#0d3815] font-mono">
                Converged Execution Matrix
              </span>
            </div>
            <p className="text-[11px] text-[#4ade80]/70 font-mono">
              Deterministic 4-phase rollout topology with explicit idempotency gates
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono">
          <span className="px-2 py-0.5 rounded bg-[#001507] text-[#39ff14] border border-[#0d3815] flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#39ff14] animate-pulse"></span>
            All Invariants Converged
          </span>
        </div>
      </div>

      {/* Plan Phases */}
      <div className="space-y-3">
        {phases.map((phase) => (
          <div
            key={phase.id}
            className="bg-[#020502] border border-[#0d3815] rounded-md p-4 space-y-3 hover:border-[#00ff66]/40 transition-colors"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#0d3815] pb-2.5">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold font-mono text-[#ffffff]">
                    {phase.name}
                  </span>
                  <span
                    className={`text-[9px] font-mono uppercase px-1.5 py-0.2 rounded border ${
                      phase.status === "converged"
                        ? "bg-[#001507] text-[#39ff14] border-[#0d3815]"
                        : "bg-[#261f00] text-[#ffdd00] border-[#ffdd00]/30"
                    }`}
                  >
                    {phase.status}
                  </span>
                </div>
                <p className="text-[11px] text-[#4ade80]/70 font-mono mt-0.5">
                  {phase.description}
                </p>
              </div>

              <div className="text-[10px] text-[#86efac] font-mono px-2 py-1 bg-[#001507] rounded border border-[#0d3815] shrink-0">
                {phase.target}
              </div>
            </div>

            {/* Verification Command Strip */}
            <div className="flex items-center justify-between gap-2 bg-[#001507] border border-[#0d3815] rounded px-3 py-1.5 text-xs font-mono">
              <div className="flex items-center gap-2 overflow-x-auto text-[#86efac]">
                <span className="text-[#00ff66] font-bold">$</span>
                <span className="truncate">{phase.verificationCommand}</span>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(phase.verificationCommand, phase.id)}
                className="text-[10px] text-[#4ade80] hover:text-[#00ff66] flex items-center gap-1 shrink-0 cursor-pointer"
              >
                {copiedId === phase.id ? <Check className="w-3 h-3 text-[#39ff14]" /> : <Copy className="w-3 h-3" />}
                Copy
              </button>
            </div>

            {/* Sub-Tasks Table */}
            <div className="space-y-1.5">
              {phase.tasks.map((task) => (
                <div
                  key={task.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2 bg-[#040e06] rounded border border-[#0d3815] text-[11px] font-mono"
                >
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#00ff66] shrink-0" />
                    <span className="text-[#ffffff] font-medium">{task.title}</span>
                    <span className="text-[#4ade80]/50 hidden sm:inline">•</span>
                    <span className="text-[#86efac] truncate">{task.targetPath}</span>
                  </div>
                  <div className="text-[#4ade80]/70 text-[10px] sm:text-right">
                    {task.idempotentVerification}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
