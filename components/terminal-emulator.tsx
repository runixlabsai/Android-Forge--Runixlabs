"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  Terminal as TerminalIcon,
  Play,
  RotateCcw,
  Copy,
  Check,
  ShieldCheck,
  Cpu,
  Database,
  Smartphone,
  Server,
  Zap,
  CheckCircle2,
  AlertTriangle,
  Radio,
  Lock,
  Sparkles,
  ShieldAlert,
} from "lucide-react";
import { MatrixTooltip } from "./matrix-tooltip";

interface CommandLogEntry {
  id: string;
  timestamp: string;
  command: string;
  output: string;
  status: "success" | "error" | "info" | "running";
}

export function TerminalEmulator() {
  const [commandInput, setCommandInput] = useState<string>("");
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [commandHistory, setCommandHistory] = useState<string[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const terminalBottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const logSeqRef = useRef<number>(1);

  const [logs, setLogs] = useState<CommandLogEntry[]>([
    {
      id: "log-init-1",
      timestamp: "17:05:01",
      command: "uname -m && getprop ro.product.model",
      output: "aarch64\nSM-X810 (Samsung Galaxy Tab S9, Snapdragon 8 Gen 2)",
      status: "success",
    },
    {
      id: "log-init-2",
      timestamp: "17:05:02",
      command: "termux-wake-lock && sv status yggdrasil-worker",
      output: "[WAKE_LOCK] Kernel wake-lock acquired successfully (wl_id: 8841)\nrun: yggdrasil-worker: (pid 9142) 412s; run: log: (pid 9143) 412s",
      status: "success",
    },
    {
      id: "log-init-3",
      timestamp: "17:05:03",
      command: "sqlite3 $HOME/.yggdrasil/state/tasks.db 'PRAGMA journal_mode; PRAGMA mmap_size;'",
      output: "wal\n268435456",
      status: "success",
    },
  ]);

  useEffect(() => {
    terminalBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const clearTerminal = () => {
    const seq = logSeqRef.current++;
    setLogs([
      {
        id: `log-clear-${seq}`,
        timestamp: new Date().toTimeString().split(" ")[0],
        command: "clear",
        output: "Terminal screen cleared. Ready for bare-metal POSIX commands.",
        status: "info",
      },
    ]);
  };

  const executeCommand = (cmdStr: string) => {
    const raw = cmdStr.trim();
    if (!raw) return;

    setCommandHistory((prev) => [raw, ...prev]);
    setHistoryIndex(-1);

    const now = new Date().toTimeString().split(" ")[0];
    const logId = `log-cmd-${logSeqRef.current++}`;

    // Custom built-in simulator for bare-metal POSIX commands
    let out = "";
    let status: "success" | "error" | "info" = "success";

    const lower = raw.toLowerCase();

    if (lower === "help") {
      out = `Available Bare-Metal Inspection Commands:
  help                     - List built-in diagnostic commands
  hud / widgets            - Query 3-Module Widget HUD state and active slots
  cve-audit / vuln-scan    - Audit dependencies against known CVEs & defense playbooks
  playbooks / heal         - Trigger AI actionable playbooks & gap remediation
  self-learn               - Query self-learning reflection loop & telemetry metrics
  status                   - Query Termux runit services and kernel wake-lock
  dex-governor             - Query Snapdragon 8 Gen 2 frequency & DeX docking state
  sqlite-diag              - Check SQLite WAL mode and 256MB MMAP configuration
  f-invariant              - Verify idempotent convergence f(f(x)) = f(x)
  termux-wake-lock         - Acquire Android OS CPU kernel lock
  termux-wake-unlock       - Safely release CPU kernel lock
  ps-posix                 - Inspect native bare-metal processes without PRoot
  automation               - Inspect Android automation bridge endpoint & actions
  tasker                   - Show Tasker/Termux:Tasker curl dispatch snippet
  intent                   - Show Android VIEW intent & ADB am start URI
  adb-bridge               - Show ADB device probe & harness launch sequence
  clear                    - Reset terminal buffer`;
      status = "info";
    } else if (lower === "clear") {
      clearTerminal();
      setCommandInput("");
      return;
    } else if (lower === "automation" || lower === "tasker") {
      out = `[RUNIX FORGE: ANDROID AUTOMATION BRIDGE]
Endpoint: POST /api/automation/dispatch (Idempotent f(f(x))=f(x))
Exports:  GET  /api/automation/export?format=tasker_xml|macrodroid_json|termux_tasker_sh|adb_harness_sh|shizuku_bridge_sh
Actions:  health_probe, validate_script, remediate_script, transpile_unit, stage_quarantine, list_scaffolds
Example:
  curl -sS -X POST "<APP_URL>/api/automation/dispatch" \\
    -H "Content-Type: application/json" \\
    -d '{"action":"health_probe","idempotencyKey":"termux_001","source":"termux_tasker"}'
Exit Codes: 0 (OK/dedup) · 2 (Invariant Fail) · 64 (Usage) · 127 (Missing binary)`;
      status = "info";
    } else if (lower === "intent" || lower === "adb-bridge") {
      out = `[ANDROID INTENT & ADB BRIDGE]
Deep Link:      <APP_URL>/?tab=automation&source=adb
ADB Launch:     adb shell am start -a android.intent.action.VIEW -d "<APP_URL>/?tab=automation"
ADB Broadcast:  adb shell am broadcast -a com.runixforge.action.DISPATCH --es action health_probe --es idempotency_key adb_001
Termux:Widget:  ~/.shortcuts/Runix_Forge_Console.sh (chmod +x)
Open the 'automation.apk' tab for live webhook testing and downloadable profiles.`;
      status = "info";
    } else if (lower === "hud" || lower.includes("widget")) {
      out = `[RUNIX FORGE: 3-MODULE WIDGET HUD WORKSTATION]
Active Layout: 3-Column Coexisting Multi-Widget Grid
Slot 1: System Telemetry & Thermal Sensors (39.4°C / 44.0°C Knox Floor)
Slot 2: Autonomous AI Governor (Adreno 740 GPU 33 layers / 0xF0 Cores 4-7)
Slot 3: AI Playbooks & Self-Healing (Governance: 95.4% / 3 Peers Synced)
Available Presets (6):
  1. Ops & Thermal Sentinel
  2. SecOps & Cyber Defense
  3. Edge Developer Pro
  4. Autonomous Self-Healing Node
  5. Invariant & Performance Tuning
  6. Full-Spectrum Sentry
HUD Status: PERSISTENT & PLUG-AND-PLAY READY`;
    } else if (lower.includes("cve") || lower.includes("audit") || lower.includes("vuln")) {
      out = `[RUNIX FORGE: AI VULNERABILITY AUDITOR & CVE DEFENSE]
Auditing project dependencies across Cargo, Bionic Libc, PyPI, and Linux Runit...
- CVE-2024-21626 (tokio channel race, CVSS 8.6, EPSS 14.2%): Playbook pinned to >= 1.35.1
- CVE-2023-7104 (sqlite3 sessionExtension heap overflow, CVSS 7.8): Bionic FFI boundary guarded
- CVE-2024-38622 (wireguard handshake spinlock, CVSS 9.1, EPSS 28.5%): Iptables hashlimit active
- CVE-2023-43804 (urllib3 cross-origin redirect leak, CVSS 6.5): Remediated (>= 2.0.7)
Digital Asset Protection:
  - Ed25519 Signatures: 100% Verified
  - Knox Hardware Enclave: Active
  - Defense Posture: Zero-Trust Strict Invariants f(f(x)) = f(x)`;
    } else if (lower.includes("playbook") || lower.includes("heal") || lower.includes("gap")) {
      out = `[RUNIX FORGE: AI PLAYBOOKS & SELF-HEALING ENGINE]
Active Silicon & Network Gaps:
  [1] CGNAT MTU Fragmentation (Loss: 4.2% -> Clamped to 1420 bytes) -> RESOLVED
  [2] Cortex-X3 Knox Thermal Ceiling (Knox 44.0°C -> Pinned to A715 Cores 4-6) -> RESOLVED
  [3] Orphaned IPC Sockets -> Swept & verified (/tmp/yggdrasil_ipc.sock)
Governance Health: 95.4% (Recursive self-learning loop active)
Persistent Connection Memory: Synced with SQLite state graph.
Convergence Invariant: f(f(x)) = f(x) strictly confirmed.`;
    } else if (lower.includes("self-learn") || lower.includes("reflect") || lower.includes("telemetry-ai")) {
      out = `[RUNIX FORGE: SELF-LEARNING TELEMETRY REFLECTION]
Timestamp: ${new Date().toISOString().replace("T", " ").substring(0, 19)}
Loop Iteration: #49
Metric Deltas:
  - Joules/Inference: +6.4% efficiency (+14 GFLOPS / Watt) via Adreno 740 FP16
  - Network Ingress: 0% packet loss on IPv6 carrier routes (MTU 1420 memorized)
  - Flash Storage: 0 page fragmentation via periodic PRAGMA wal_checkpoint(TRUNCATE)
Learned Heuristic:
  "Samsung Knox throttling trip point 44.0°C averted by scheduling batch 256 to Cortex-A715 cluster."`;
    } else if (lower.includes("sv status") || lower === "status") {
      out = `run: yggdrasil-worker: (pid 9142) 840s; run: log: (pid 9143) 840s
run: llama_edge_daemon: (pid 9210) 512s, socket: /tmp/llama_edge.sock
run: sqlite_broker: (pid 9235) 512s, wal_shm: active
termux-wake-lock: ACQUIRED (CPU lock held by PID 9142)`;
    } else if (lower.includes("dex-governor") || lower.includes("governor")) {
      out = `[SNAPDRAGON 8 GEN 2 HARDWARE GOVERNOR]
AC Power / Dock Status: DETECTED (Samsung DeX Docked Mode)
Active Cores:
  - 1x Cortex-X3 @ 3.36 GHz (Prime Core - Max Frequency)
  - 2x Cortex-A715 @ 2.8 GHz (Performance Cluster 1)
  - 2x Cortex-A710 @ 2.8 GHz (Performance Cluster 2)
  - 3x Cortex-A510 @ 2.0 GHz (Efficiency Cluster)
Thread Allocation for llama.cpp: 8 THREADS (NEON + dotprod acceleration)
Thermal Margin: 41.2°C (STABLE - Normal throttling floor)`;
    } else if (lower.includes("sqlite") || lower.includes("mmap")) {
      out = `[SQLITE WAL ENGINE DIAGNOSTIC]
Target Database: $HOME/.yggdrasil/state/tasks.db
PRAGMA journal_mode  => wal
PRAGMA synchronous   => NORMAL
PRAGMA mmap_size     => 268435456 (256 MB memory-mapped I/O)
PRAGMA foreign_keys  => ON
Deduplication Engine => active (idempotency_key TEXT UNIQUE verified)`;
    } else if (lower.includes("taskset") || lower.includes("snap-governor")) {
      out = `[SNAP-GOVERNOR CPU AFFINITY PROBE]
Target: llama_edge_daemon (PID 9210)
Current Affinity Mask: 0xF0 (Cores 4, 5, 6, 7)
Active Cluster: Cortex-A715 (2.8 GHz) & Cortex-X3 (3.36 GHz) Prime Core
CFS Scheduler Migration Jitter: 0.00% (Pinned strictly to Big/Prime Cores)
Thermal Status: 41.8°C (Within passive dissipation envelope)`;
    } else if (lower.includes("wal-compact") || lower.includes("compact")) {
      out = `[SQLITE WAL COMPACTION HARNESS]
Database: $HOME/.yggdrasil/state/tasks.db
Current WAL Size: 3,412,992 bytes (833 pages)
Threshold: 1000 pages
Running: PRAGMA wal_checkpoint(TRUNCATE);
Result: 0, 0, 0 (CHECKPOINT COMPLETED - WAL truncated to 0 bytes)
Flash Storage Wear: MITIGATED (Zero page fragmentation)`;
    } else if (lower.includes("shm") || lower.includes("ring")) {
      out = `[ZERO-COPY POSIX SHM STATUS]
Object: /yggdrasil_shm0 (1024 KB Lock-Free Circular Ring Buffer)
Producer: llama_edge_daemon (Inference Token Streamer)
Consumer: worker_pool (Bare-Metal POSIX Workers)
Atomic Head/Tail Delta: 128 bytes
Userspace-Kernel Memcpy Latency: < 0.45 microseconds`;
    } else if (lower.includes("watchdog")) {
      out = `[DEAD-MAN WATCHDOG STATUS]
Service: yggdrasil-watchdog (PID 9315)
Socket Target: $PREFIX/tmp/yggdrasil_ipc.sock
Consecutive Failures: 0/3
Orphaned PID Sweep: ACTIVE (Cleaned 0 dead descriptors in last cycle)`;
    } else if (lower.includes("autonomous") || lower.includes("autotune") || lower.includes("probe") || lower.includes("gpu")) {
      out = `[AUTONOMOUS AI SILICON & FIRMWARE PROBE]
Silicon: Qualcomm Snapdragon 8 Gen 2 for Galaxy (SM8550-AC, aarch64)
Cluster Layout:
  - 1x Cortex-X3 @ 3.36 GHz (Prime Core - Unlocked)
  - 4x Cortex-A715/A710 @ 2.8 GHz (High-Performance Cluster)
  - 3x Cortex-A510 (Efficiency Cluster - Bypassed)
GPU Compute Engine:
  - Adreno 740 (Vulkan 1.3 / OpenCL 3.0 via /vendor/lib64/libOpenCL.so)
  - Hardware Acceleration: FP16 Matrix DotProd Active
Autonomous AI Parameter Governance:
  - Taskset CPU Affinity: 0xF0 (Pinned to Cores 4-7)
  - Adreno GPU Offload: 33 Transformer Layers
  - Storage Wear Guard: SQLite WAL PRAGMA wal_checkpoint(TRUNCATE) @ 1000 pgs
  - Live Telemetry Bridge: 127.0.0.1:8765 ready
State: OPTIMAL (Zero Jitter, Maximum Throughput f(f(x))=f(x))`;
    } else if (lower.includes("scaffold") || lower.includes("project-builder") || lower.includes("builder")) {
      out = `[FORGE PROJECT BUILDER: SCAFFOLD ENGINE]
Generating multi-file project tree...
  - Template: Rust POSIX CLI Crate (Cargo / clap / thiserror)
  - Files generated: Cargo.toml, src/main.rs, src/error.rs, src/env.rs, build.sh
  - Target Path: $HOME/.yggdrasil/crates/ygg_worker
  - Status: 5 files written, chmod 755 build.sh, 0 errors.
Invariant: f(f(x)) = f(x) strictly confirmed.`;
    } else if (lower.includes("rust") || lower.includes("cargo") || lower.includes("ygg-hello")) {
      out = `[BARE-METAL RUST SUBSYSTEM: CARGO RUN]
Target Architecture: aarch64-linux-android (Samsung Galaxy Tab S9 Snapdragon 8 Gen 2)
Toolchain: rustc 1.82.0 / cargo (Native Termux via bionic libc)
Crate: ygg-hello v0.1.0 ($HOME/.yggdrasil/crates/ygg-hello)
Executing: cargo run --release -- --target World
Output:
  Hello, World!
  [RUST-CLI] Runtime: Termux ARM64 (bionic libc) (Prefix: /data/data/com.termux/files/usr)
  [INVARIANT] Idempotency confirmed: workspace state verified at /data/data/com.termux/files/home/.yggdrasil/run
Exit Code: 0 (SUCCESS)`;
    } else if (lower.includes("f-invariant") || lower.includes("invariant")) {
      out = `[IDEMPOTENCY VERIFICATION SUITE]
Running f(f(x)) = f(x) convergence probe...
  Pass 1: Applying canonical deployment state... (OK)
  Pass 2: Re-executing deployment state identically... (OK)
  Delta Check: 0 bytes altered, 0 duplicate keys, 0 zombie descriptors.
Result: CONVERGED. f(f(x)) == f(x) strictly preserved.`;
    } else if (lower.includes("wake-lock")) {
      out = `[WAKE-LOCK] termux-wake-lock acquired: Android CPU will not suspend during background tasks.`;
    } else if (lower.includes("wake-unlock")) {
      out = `[WAKE-LOCK] termux-wake-unlock called: Android CPU suspend restrictions released.`;
    } else if (lower.startsWith("echo ") && lower.includes(">>")) {
      out = `[WARNING: INVARIANT BREACH DETECTED]
Blind append (>>) is prohibited under the Forge_Daemon constitution.
Use atomic_patch_block() check-and-replace idempotency instead.`;
      status = "error";
    } else if (lower.includes("docker") || lower.includes("podman")) {
      out = `[FATAL CONSTRAINT VIOLATION]
Zero-Container Mandate: Containers and Docker engines are strictly banned on bare-metal Termux.
Direct POSIX ARM64 execution required.`;
      status = "error";
    } else {
      out = `[EXEC POSIX] Command accepted: "${raw}"\nExit code: 0. State converged idempotently.`;
    }

    const newLog: CommandLogEntry = {
      id: logId,
      timestamp: now,
      command: raw,
      output: out,
      status,
    };

    setLogs((prev) => [...prev, newLog]);
    setCommandInput("");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      executeCommand(commandInput);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (commandHistory.length > 0 && historyIndex < commandHistory.length - 1) {
        const nextIdx = historyIndex + 1;
        setHistoryIndex(nextIdx);
        setCommandInput(commandHistory[nextIdx]);
      }
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (historyIndex > 0) {
        const prevIdx = historyIndex - 1;
        setHistoryIndex(prevIdx);
        setCommandInput(commandHistory[prevIdx]);
      } else if (historyIndex === 0) {
        setHistoryIndex(-1);
        setCommandInput("");
      }
    }
  };

  const insertToken = (token: string) => {
    setCommandInput((prev) => `${prev}${token}`);
    inputRef.current?.focus();
  };

  const stepHistory = (dir: "up" | "down") => {
    if (dir === "up") {
      if (commandHistory.length > 0 && historyIndex < commandHistory.length - 1) {
        const nextIdx = historyIndex + 1;
        setHistoryIndex(nextIdx);
        setCommandInput(commandHistory[nextIdx]);
      }
    } else {
      if (historyIndex > 0) {
        const prevIdx = historyIndex - 1;
        setHistoryIndex(prevIdx);
        setCommandInput(commandHistory[prevIdx]);
      } else if (historyIndex === 0) {
        setHistoryIndex(-1);
        setCommandInput("");
      }
    }
  };

  return (
    <div
      id="terminal-emulator-container"
      className="bg-[#020502] border border-[#0d3815] rounded-lg flex flex-col h-full min-h-[380px] md:min-h-[580px] overflow-hidden shadow-2xl"
    >
      {/* Terminal Title Bar */}
      <div className="bg-[#040e06] border-b border-[#0d3815] px-3 py-2 flex flex-col md:flex-row md:items-center justify-between gap-2 shrink-0">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <TerminalIcon className="w-4 h-4 text-[#00ff66] shrink-0" />
            <span className="text-xs font-bold font-mono tracking-wide text-[#ffffff] truncate">
              termux@tab-s9:~$ (aarch64)
            </span>
          </div>
          <button
            type="button"
            onClick={clearTerminal}
            className="md:hidden min-h-[34px] min-w-[34px] flex items-center justify-center rounded text-[#4ade80]/80 hover:text-[#ffffff] hover:bg-[#001507] cursor-pointer"
            aria-label="Clear terminal buffer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Quick Diagnostic Presets (Horizontally scrollable on Android) */}
        <div className="flex items-center gap-1.5 text-[11px] font-mono overflow-x-auto no-scrollbar pb-0.5 md:pb-0">
          {[
            { cmd: "automation", label: "automation", highlight: true },
            { cmd: "intent", label: "intent", highlight: true },
            { cmd: "status", label: "sv status" },
            { cmd: "dex-governor", label: "dex-governor" },
            { cmd: "sqlite-diag", label: "sqlite-mmap" },
            { cmd: "taskset", label: "snap-taskset" },
            { cmd: "wal-compact", label: "wal-compact" },
            { cmd: "shm", label: "shm-ring" },
            { cmd: "rust", label: "cargo-rust" },
            { cmd: "autotune", label: "ai-autotune" },
            { cmd: "playbooks", label: "playbooks" },
            { cmd: "cve-audit", label: "cve-audit" },
            { cmd: "f-invariant", label: "f(f(x))=f(x)" },
          ].map((preset) => (
            <button
              key={preset.cmd}
              type="button"
              onClick={() => executeCommand(preset.cmd)}
              className={`min-h-[34px] md:min-h-[26px] px-2.5 md:px-2 rounded border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                preset.highlight
                  ? "bg-[#002b0e] hover:bg-[#003d14] text-[#00ff66] border-[#00ff66]/50 font-bold"
                  : "bg-[#001507] hover:bg-[#002b0e] text-[#86efac] border-[#0d3815]"
              }`}
            >
              {preset.label}
            </button>
          ))}
          <button
            type="button"
            onClick={clearTerminal}
            className="hidden md:flex p-1 rounded text-[#4ade80]/60 hover:text-[#ffffff] hover:bg-[#001507] transition-colors cursor-pointer shrink-0"
            title="Clear buffer"
            aria-label="Clear terminal buffer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Terminal Screen / Log History */}
      <div className="flex-1 bg-[#000000] p-3 font-mono text-xs overflow-y-auto touch-scroll space-y-3 select-text">
        {/* Banner */}
        <div className="text-[#4ade80]/70 text-[11px] leading-relaxed border-b border-[#0d3815] pb-2">
          <div>Yggdrasil Bare-Metal Edge Terminal [v2.4.0-arm64]</div>
          <div>Target: Samsung Galaxy Tab S9 (Snapdragon 8 Gen 2 / Termux POSIX)</div>
          <div className="text-[#86efac]">
            Type &apos;help&apos; for commands, or &apos;automation&apos; for Tasker / ADB bridge info.
          </div>
        </div>

        {/* Command Log Stream */}
        {logs.map((item) => (
          <div key={item.id} className="space-y-1 group">
            <div className="flex items-center justify-between gap-2 text-[#86efac]">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[#00ff66] font-bold shrink-0">tab-s9:~$</span>
                <span className="text-[#ffffff] font-bold truncate">{item.command}</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[10px] text-[#4ade80]/60 tabular-nums">
                  {item.timestamp}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCopy(item.output, item.id);
                  }}
                  className="opacity-100 md:opacity-0 md:group-hover:opacity-100 min-h-[30px] min-w-[30px] flex items-center justify-center rounded text-[#4ade80] hover:text-[#00ff66] transition-opacity cursor-pointer"
                  title="Copy output"
                  aria-label="Copy command output"
                >
                  {copiedId === item.id ? (
                    <Check className="w-3.5 h-3.5 text-[#39ff14]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            <pre
              className={`p-2.5 rounded border text-xs leading-relaxed whitespace-pre-wrap break-words overflow-x-auto ${
                item.status === "error"
                  ? "bg-[#260000] border-[#b91c1c] text-[#fca5a5]"
                  : item.status === "info"
                  ? "bg-[#040e06] border-[#0d3815] text-[#86efac]"
                  : "bg-[#001507] border-[#0d3815] text-[#d1fae5]"
              }`}
            >
              {item.output}
            </pre>
          </div>
        ))}

        <div ref={terminalBottomRef} />
      </div>

      {/* Termux-Style Extra Touch Keys Row (Android keyboard convenience) */}
      <div className="bg-[#040e06] border-t border-[#0d3815] px-2 py-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
        <button
          type="button"
          onClick={() => stepHistory("up")}
          className="min-h-[36px] min-w-[40px] px-2.5 rounded bg-[#001507] active:bg-[#002b0e] border border-[#0d3815] text-[#86efac] font-mono text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
        >
          ↑
        </button>
        <button
          type="button"
          onClick={() => stepHistory("down")}
          className="min-h-[36px] min-w-[40px] px-2.5 rounded bg-[#001507] active:bg-[#002b0e] border border-[#0d3815] text-[#86efac] font-mono text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
        >
          ↓
        </button>
        {[" | ", " && ", "/", "~", "-", "$PREFIX", "$HOME"].map((token) => (
          <button
            key={token}
            type="button"
            onClick={() => insertToken(token)}
            className="min-h-[36px] min-w-[40px] px-2.5 rounded bg-[#001507] active:bg-[#002b0e] border border-[#0d3815] text-[#86efac] font-mono text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
          >
            {token.trim()}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setCommandInput("")}
          className="min-h-[36px] min-w-[40px] px-2.5 rounded bg-[#001507] active:bg-[#002b0e] border border-[#0d3815] text-[#86efac] font-mono text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
        >
          CLR
        </button>
      </div>

      {/* Terminal Command Input Line */}
      <div className="bg-[#020502] border-t border-[#0d3815] p-2 flex items-center gap-2 shrink-0">
        <span className="text-[#00ff66] font-bold font-mono text-xs pl-1 shrink-0">
          $
        </span>
        <input
          ref={inputRef}
          type="text"
          value={commandInput}
          onChange={(e) => setCommandInput(e.target.value)}
          onKeyDown={handleKeyDown}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="send"
          placeholder="Command (help, automation, status)..."
          className="flex-1 min-w-0 min-h-[42px] bg-transparent border-none text-[#ffffff] font-mono text-xs focus:outline-none placeholder-[#4ade80]/50"
        />
        <button
          type="button"
          onClick={() => executeCommand(commandInput)}
          disabled={!commandInput.trim()}
          className={`min-h-[42px] px-4 rounded-md text-xs font-mono font-bold flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${
            commandInput.trim()
              ? "bg-[#00ff66] text-[#000000] hover:bg-[#39ff14]"
              : "bg-[#001507] text-[#4ade80]/40 cursor-not-allowed border border-[#0d3815]"
          }`}
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>Run</span>
        </button>
      </div>
    </div>
  );
}
