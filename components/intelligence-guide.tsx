"use client";

import React, { useState } from "react";
import { BookOpen, ShieldCheck, Cpu, Database, Zap, Terminal, Copy, Check, ExternalLink, ChevronRight, FileText } from "lucide-react";
import { MatrixTooltip } from "./matrix-tooltip";

export function IntelligenceGuide() {
  const [activeSection, setActiveSection] = useState<string>("invariant-1");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const sections = [
    {
      id: "invariant-1",
      title: "1. Run-Many Idempotency f(f(x)) = f(x)",
      subtitle: "Existence Gates & Atomic Transitions",
      icon: ShieldCheck,
      content: (
        <div className="space-y-4">
          <p className="text-xs text-[#d1fae5] leading-relaxed">
            Executing any script, setup, or API handler N times consecutively MUST yield the exact same end state as executing it once with zero side effects, state pollution, or duplications.
          </p>
          <div className="bg-[#020502] border border-[#0d3815] rounded p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono font-bold text-[#86efac]">Atomic Configuration Mutation Standard</span>
              <button
                type="button"
                onClick={() =>
                  handleCopy(
                    `# Idempotent Block Injection Pattern
atomic_patch_block() {
    local target="$1"
    local marker="$2"
    local content="$3"
    local tmp
    tmp=$(mktemp "\${target}.tmp.XXXXXX")
    
    if [ -f "$target" ]; then
        # Strip old version of managed block
        sed "/# --- BEGIN \${marker} ---/,/# --- END \${marker} ---/d" "$target" > "$tmp"
    fi
    
    # Inject refreshed managed block
    cat << EOF >> "$tmp"
# --- BEGIN \${marker} ---
\${content}
# --- END \${marker} ---
EOF
    chmod 644 "$tmp"
    mv -f "$tmp" "$target"
}`,
                    "code-patch-block"
                  )
                }
                className="text-[10px] text-[#4ade80] hover:text-[#00ff66] flex items-center gap-1 cursor-pointer"
              >
                {copiedId === "code-patch-block" ? <Check className="w-3 h-3 text-[#39ff14]" /> : <Copy className="w-3 h-3" />}
                Copy Pattern
              </button>
            </div>
            <pre className="text-[11px] font-mono text-[#4ade80] overflow-x-auto leading-relaxed whitespace-pre">
{`# Idempotent Block Injection Pattern
atomic_patch_block() {
    local target="$1"
    local marker="$2"
    local content="$3"
    local tmp
    tmp=$(mktemp "\${target}.tmp.XXXXXX")
    
    if [ -f "$target" ]; then
        sed "/# --- BEGIN \${marker} ---/,/# --- END \${marker} ---/d" "$target" > "$tmp"
    fi
    
    cat << EOF >> "$tmp"
# --- BEGIN \${marker} ---
\${content}
# --- END \${marker} ---
EOF
    chmod 644 "$tmp"
    mv -f "$tmp" "$target"
}`}
            </pre>
          </div>
          <div className="grid grid-cols-2 gap-3 text-[11px]">
            <div className="p-2.5 rounded bg-[#040e06] border border-[#0d3815]">
              <span className="font-bold text-[#ef4444]">Banned:</span> Blind append (<code className="text-[#fca5a5]">&gt;&gt; ~/.bashrc</code>), naked mkdir without <code className="text-[#86efac]">-p</code>, bare <code className="text-[#fca5a5]">CREATE TABLE</code>.
            </div>
            <div className="p-2.5 rounded bg-[#040e06] border border-[#0d3815]">
              <span className="font-bold text-[#00ff66]">Mandated:</span> Check-and-replace idempotency, atomic file swaps, declarative existence gates.
            </div>
          </div>
        </div>
      ),
    },
    {
      id: "invariant-2",
      title: "2. Android Battery Survivability & Wake-Locks",
      subtitle: "Kernel Wake-Lock & POSIX Signal Handling",
      icon: Zap,
      content: (
        <div className="space-y-4">
          <p className="text-xs text-[#d1fae5] leading-relaxed">
            On Samsung Galaxy Tab S9 (Snapdragon 8 Gen 2), background processes are terminated aggressively by Android OneUI unless explicitly governed by <code className="text-[#00ff66]">termux-wake-lock</code>. Daemons must acquire locks on startup and release them cleanly on all POSIX termination signals.
          </p>
          <div className="bg-[#020502] border border-[#0d3815] rounded p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono font-bold text-[#86efac]">Kernel Wake-Lock Trapping Standard</span>
              <button
                type="button"
                onClick={() =>
                  handleCopy(
                    `# Standard POSIX Signal Trap with Wake-Lock Release
cleanup() {
    local sig=\${1:-EXIT}
    echo "[INFO] Trapped signal: \$sig. Releasing wake lock..."
    termux-wake-unlock 2>/dev/null || true
    rm -f "\$PID_FILE" "\$SOCK_FILE"
    exit 0
}

trap 'cleanup SIGHUP' SIGHUP
trap 'cleanup SIGINT' SIGINT
trap 'cleanup SIGTERM' SIGTERM
trap 'cleanup EXIT' EXIT

# Acquire Android CPU kernel lock
termux-wake-lock`,
                    "code-trap-block"
                  )
                }
                className="text-[10px] text-[#4ade80] hover:text-[#00ff66] flex items-center gap-1 cursor-pointer"
              >
                {copiedId === "code-trap-block" ? <Check className="w-3 h-3 text-[#39ff14]" /> : <Copy className="w-3 h-3" />}
                Copy Pattern
              </button>
            </div>
            <pre className="text-[11px] font-mono text-[#4ade80] overflow-x-auto leading-relaxed whitespace-pre">
{`# Standard POSIX Signal Trap with Wake-Lock Release
cleanup() {
    local sig=\${1:-EXIT}
    echo "[INFO] Trapped signal: \$sig. Releasing wake lock..."
    termux-wake-unlock 2>/dev/null || true
    rm -f "\$PID_FILE" "\$SOCK_FILE"
    exit 0
}

trap 'cleanup SIGHUP' SIGHUP
trap 'cleanup SIGINT' SIGINT
trap 'cleanup SIGTERM' SIGTERM
trap 'cleanup EXIT' EXIT

termux-wake-lock`}
            </pre>
          </div>
        </div>
      ),
    },
    {
      id: "invariant-3",
      title: "3. SQLite WAL & 256MB MMAP I/O Engine",
      subtitle: "Zero Stand-Alone Server Daemons",
      icon: Database,
      content: (
        <div className="space-y-4">
          <p className="text-xs text-[#d1fae5] leading-relaxed">
            Persistent storage strictly leverages embedded SQLite with Write-Ahead Logging (WAL) and memory-mapped I/O (<code className="text-[#00ff66]">PRAGMA mmap_size = 268435456</code>). This provides concurrent reads while writes are serialized without running heavyweight daemon processes like PostgreSQL or MySQL.
          </p>
          <div className="bg-[#020502] border border-[#0d3815] rounded p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono font-bold text-[#86efac]">SQLite Pragmas Standard</span>
              <button
                type="button"
                onClick={() =>
                  handleCopy(
                    `PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA mmap_size = 268435456;
PRAGMA temp_store = MEMORY;
PRAGMA foreign_keys = ON;`,
                    "code-sqlite-pragmas"
                  )
                }
                className="text-[10px] text-[#4ade80] hover:text-[#00ff66] flex items-center gap-1 cursor-pointer"
              >
                {copiedId === "code-sqlite-pragmas" ? <Check className="w-3 h-3 text-[#39ff14]" /> : <Copy className="w-3 h-3" />}
                Copy SQL
              </button>
            </div>
            <pre className="text-[11px] font-mono text-[#4ade80] overflow-x-auto leading-relaxed whitespace-pre">
{`PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA mmap_size = 268435456;
PRAGMA temp_store = MEMORY;
PRAGMA foreign_keys = ON;`}
            </pre>
          </div>
        </div>
      ),
    },
    {
      id: "invariant-4",
      title: "4. Zero-Container & Bare-Metal POSIX Boundaries",
      subtitle: "Termux $PREFIX and $HOME Conventions",
      icon: Terminal,
      content: (
        <div className="space-y-4">
          <p className="text-xs text-[#d1fae5] leading-relaxed">
            Emulation layers (PRoot, Docker, chroot) add excessive syscall translation overhead on ARM64 Android kernels. All automation targets native Termux POSIX boundaries:
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="p-3 bg-[#020502] border border-[#0d3815] rounded">
              <div className="text-[#00ff66] font-bold font-mono mb-1">Prefix Binaries & Libs</div>
              <code className="text-[#86efac] block font-mono text-[11px]">$PREFIX = /data/data/com.termux/files/usr</code>
              <p className="text-[11px] text-[#4ade80]/70 mt-1">
                Native binary targets: bash, sqlite3, llama-cli, python3, runit.
              </p>
            </div>
            <div className="p-3 bg-[#020502] border border-[#0d3815] rounded">
              <div className="text-[#00ff66] font-bold font-mono mb-1">User Space & Data</div>
              <code className="text-[#86efac] block font-mono text-[11px]">$HOME = /data/data/com.termux/files/home</code>
              <p className="text-[11px] text-[#4ade80]/70 mt-1">
                Runtime databases, logs, socket files at <code className="text-[#86efac]">$HOME/.yggdrasil/</code>.
              </p>
            </div>
          </div>
        </div>
      ),
    },
    {
      id: "invariant-5",
      title: "5. Snapdragon 8 Gen 2 Thermal & Battery Governor",
      subtitle: "DeX Docked (8 Threads) vs Mobile Battery (4 Threads)",
      icon: Cpu,
      content: (
        <div className="space-y-4">
          <p className="text-xs text-[#d1fae5] leading-relaxed">
            Edge LLM inference via native ARM64 <code className="text-[#00ff66]">llama.cpp</code> with NEON/dotprod instructions utilizes a hardware governor that dynamically tunes CPU thread scheduling:
          </p>
          <ul className="space-y-2 text-xs text-[#d1fae5]">
            <li className="flex items-start gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#00ff66] mt-1.5 shrink-0" />
              <span>
                <strong className="text-[#ffffff]">Samsung DeX Docked / AC Power:</strong> 8 CPU threads enabled (1x Cortex-X3 @ 3.36GHz, 2x Cortex-A715, 2x Cortex-A710, 3x Cortex-A510). Maximum batch throughput.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#ffdd00] mt-1.5 shrink-0" />
              <span>
                <strong className="text-[#ffffff]">Battery Mode:</strong> 4 CPU performance threads enabled, preserving battery life and avoiding thermal throttling spikes.
              </span>
            </li>
          </ul>
        </div>
      ),
    },
  ];

  return (
    <div id="intelligence-guide-module" className="space-y-4">
      {/* Header with Matrix & Obsidian styling */}
      <div className="bg-[#020502] border border-[#0d3815] rounded-md p-3.5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded bg-[#001507] border border-[#0d3815] flex items-center justify-center text-[#00ff66]">
            <BookOpen className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#ffffff]">
                IntelligenceGuide
              </h3>
              <span className="text-[10px] px-2 py-0.2 rounded bg-[#001f0a] text-[#86efac] border border-[#0d3815] font-mono">
                Knowledge Vault & Invariants
              </span>
            </div>
            <p className="text-[11px] text-[#4ade80]/70 font-mono">
              Systems architecture guidelines, bare-metal Termux boundaries, and zero-placeholder invariants
            </p>
          </div>
        </div>

        <MatrixTooltip
          title="System Document"
          description="forge_daemon_system_instruction.md reference"
          category="DOCUMENTATION"
        >
          <div className="flex items-center gap-1.5 text-xs text-[#86efac] bg-[#001507] px-2.5 py-1 rounded border border-[#0d3815] font-mono">
            <FileText className="w-3.5 h-3.5 text-[#00ff66]" />
            <span>vault://yggdrasil/invariants.md</span>
          </div>
        </MatrixTooltip>
      </div>

      {/* Obsidian Two-Column Layout */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        {/* Left Navigation Tree */}
        <div className="md:col-span-4 space-y-1.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#4ade80]/70 px-2 py-1">
            Architectural Directives
          </div>
          {sections.map((section) => {
            const Icon = section.icon;
            const isSelected = activeSection === section.id;
            return (
              <button
                key={section.id}
                type="button"
                onClick={() => setActiveSection(section.id)}
                className={`w-full text-left p-2.5 rounded border transition-all cursor-pointer flex items-center justify-between ${
                  isSelected
                    ? "bg-[#001507] border-[#00ff66]/60 text-[#ffffff] shadow-sm shadow-[#00ff66]/10"
                    : "bg-[#020502] border-[#0d3815] text-[#4ade80]/70 hover:text-[#86efac] hover:bg-[#001507]/40"
                }`}
              >
                <div className="flex items-center gap-2">
                  <Icon className={`w-3.5 h-3.5 ${isSelected ? "text-[#00ff66]" : "text-[#4ade80]/70"}`} />
                  <div>
                    <div className="text-xs font-mono font-medium truncate max-w-[200px]">
                      {section.title}
                    </div>
                    <div className="text-[10px] text-[#4ade80]/60 truncate max-w-[200px]">
                      {section.subtitle}
                    </div>
                  </div>
                </div>
                <ChevronRight className={`w-3 h-3 ${isSelected ? "text-[#00ff66]" : "text-[#0d3815]"}`} />
              </button>
            );
          })}
        </div>

        {/* Right Content Reader */}
        <div className="md:col-span-8">
          <div className="bg-[#020502] border border-[#0d3815] rounded-md p-4 min-h-[380px]">
            {sections.find((s) => s.id === activeSection)?.content}
          </div>
        </div>
      </div>
    </div>
  );
}
