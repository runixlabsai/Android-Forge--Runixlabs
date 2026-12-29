"use client";

import React, { useState } from "react";
import Image from "next/image";
import {
  LayoutGrid,
  Columns,
  Maximize2,
  Minimize2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Sparkles,
  Cpu,
  Activity,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Brain,
  Terminal as TerminalIcon,
  FolderGit2,
  Zap,
  Layers,
  Play,
  CheckCircle2,
  AlertTriangle,
  ArrowRightLeft,
  Lock,
  Wifi,
  Copy,
  Check,
  Database,
  Sliders,
  ExternalLink,
} from "lucide-react";
import { MatrixTooltip } from "./matrix-tooltip";

export type AvailableModuleId =
  | "telemetry"
  | "autonomous"
  | "mesh_server"
  | "playbooks"
  | "auditor"
  | "terminal"
  | "project_builder"
  | "enhancements"
  | "validator"
  | "canonical";

export interface ModuleDefinition {
  id: AvailableModuleId;
  name: string;
  category: string;
  icon: React.ComponentType<{ className?: string }>;
  description: string;
}

export const MODULE_REGISTRY: Record<AvailableModuleId, ModuleDefinition> = {
  telemetry: {
    id: "telemetry",
    name: "System Telemetry & Thermal",
    category: "SILICON SENSORS",
    icon: Activity,
    description: "Snapdragon 8 Gen 2 live thermals, core frequencies, and Knox throttling trip points.",
  },
  autonomous: {
    id: "autonomous",
    name: "Autonomous AI Governor",
    category: "AI GOVERNANCE",
    icon: Cpu,
    description: "Adreno 740 OpenCL GPU offloading, core pinning (0xF0), and automated hardware autotuning.",
  },
  mesh_server: {
    id: "mesh_server",
    name: "Encrypted Mesh Server",
    category: "ZERO-TRUST VPN",
    icon: Shield,
    description: "WireGuard & Tailscale micro-server with Noise_IKpsk2 encryption and carrier keepalive.",
  },
  playbooks: {
    id: "playbooks",
    name: "Playbooks & Self-Healing",
    category: "RESILIENCY",
    icon: Brain,
    description: "Active silicon gaps, multi-choice remedies, and persistent peer connection memory.",
  },
  auditor: {
    id: "auditor",
    name: "AI Vulnerability Auditor",
    category: "CYBER DEFENSE",
    icon: ShieldAlert,
    description: "Scans dependencies against CVE databases (NVD, CISA KEV, EPSS) with defensive playbooks.",
  },
  terminal: {
    id: "terminal",
    name: "Bare-Metal POSIX Terminal",
    category: "SHELL STREAM",
    icon: TerminalIcon,
    description: "Real-time command stream executing bare-metal POSIX daemons without container overhead.",
  },
  project_builder: {
    id: "project_builder",
    name: "ProjectBuilder Engine",
    category: "SCAFFOLDING",
    icon: FolderGit2,
    description: "Synthesize multi-file Rust CLI, Android Service, or Ubuntu Utility boilerplates.",
  },
  enhancements: {
    id: "enhancements",
    name: "Performance Enhancements",
    category: "PERF TUNING",
    icon: Zap,
    description: "SQLite WAL compactor, SIGHUP hot-reload, and zero-copy POSIX ring buffers.",
  },
  validator: {
    id: "validator",
    name: "Invariants & AST Linter",
    category: "STATIC ANALYSIS",
    icon: ShieldCheck,
    description: "Zero-container invariant checker, FHS sandbox compliance, and f(f(x))=f(x) verification.",
  },
  canonical: {
    id: "canonical",
    name: "Canonical Scaffolds Vault",
    category: "VERIFIED TEMPLATES",
    icon: Layers,
    description: "Production templates for Termux runit, SQLite MMAP, and Edge AI daemons.",
  },
};

export interface HudPreset {
  id: string;
  name: string;
  description: string;
  slots: [AvailableModuleId, AvailableModuleId, AvailableModuleId];
}

export const HUD_PRESETS: HudPreset[] = [
  {
    id: "ops_thermal_sentinel",
    name: "Preset 1: Ops & Thermal Sentinel",
    description: "Hardware telemetry, autonomous governor, and self-healing gap remediator.",
    slots: ["telemetry", "autonomous", "playbooks"],
  },
  {
    id: "secops_cyber_defense",
    name: "Preset 2: SecOps & Cyber Defense",
    description: "CVE dependency auditor, encrypted mesh server, and terminal stream.",
    slots: ["auditor", "mesh_server", "terminal"],
  },
  {
    id: "edge_developer_pro",
    name: "Preset 3: Edge Developer Pro",
    description: "Project builder, canonical scaffolds vault, and POSIX terminal console.",
    slots: ["project_builder", "canonical", "terminal"],
  },
  {
    id: "autonomous_healing_node",
    name: "Preset 4: Autonomous Self-Healing Node",
    description: "Autonomous GPU governor, AI playbooks, and encrypted mesh tunnel.",
    slots: ["autonomous", "playbooks", "mesh_server"],
  },
  {
    id: "invariant_perf_tuning",
    name: "Preset 5: Invariant & Performance Tuning",
    description: "Performance enhancements, hardware telemetry, and invariants AST linter.",
    slots: ["enhancements", "telemetry", "validator"],
  },
  {
    id: "full_spectrum_sentry",
    name: "Preset 6: Full-Spectrum Sentry",
    description: "Vulnerability auditor, system telemetry, and self-healing playbooks.",
    slots: ["auditor", "telemetry", "playbooks"],
  },
];

export interface SlotState {
  moduleId: AvailableModuleId;
  isCollapsed: boolean;
  widthFactor: "normal" | "wide"; // normal = 1fr, wide = 2fr
}

export function ModularWidgetHud({
  onNavigateToTab,
}: {
  onNavigateToTab?: (tabId: string) => void;
}) {
  // 3 Simultaneous Coexisting Slots
  const [slots, setSlots] = useState<[SlotState, SlotState, SlotState]>([
    { moduleId: "telemetry", isCollapsed: false, widthFactor: "normal" },
    { moduleId: "autonomous", isCollapsed: false, widthFactor: "normal" },
    { moduleId: "playbooks", isCollapsed: false, widthFactor: "normal" },
  ]);

  const [activePresetId, setActivePresetId] = useState<string>("ops_thermal_sentinel");
  const [layoutMode, setLayoutMode] = useState<"3_col" | "focus_center" | "stacked">("3_col");
  const [isPersistentPinned, setIsPersistentPinned] = useState<boolean>(true);
  const [liveActionFeedback, setLiveActionFeedback] = useState<string | null>(null);

  // Apply Preset
  const handleSelectPreset = (presetId: string) => {
    setActivePresetId(presetId);
    const preset = HUD_PRESETS.find((p) => p.id === presetId);
    if (preset) {
      setSlots([
        { moduleId: preset.slots[0], isCollapsed: false, widthFactor: "normal" },
        { moduleId: preset.slots[1], isCollapsed: false, widthFactor: "normal" },
        { moduleId: preset.slots[2], isCollapsed: false, widthFactor: "normal" },
      ]);
      setLiveActionFeedback(`Loaded ${preset.name}`);
      setTimeout(() => setLiveActionFeedback(null), 3000);
    }
  };

  // Plug-and-Play Change Module in a specific Slot
  const handleUpdateSlotModule = (slotIndex: 0 | 1 | 2, newModuleId: AvailableModuleId) => {
    setSlots((prev) => {
      const copy = [...prev] as [SlotState, SlotState, SlotState];
      copy[slotIndex] = { ...copy[slotIndex], moduleId: newModuleId };
      return copy;
    });
    setActivePresetId("custom");
  };

  // Toggle Collapse on a Slot
  const handleToggleCollapse = (slotIndex: 0 | 1 | 2) => {
    setSlots((prev) => {
      const copy = [...prev] as [SlotState, SlotState, SlotState];
      copy[slotIndex] = { ...copy[slotIndex], isCollapsed: !copy[slotIndex].isCollapsed };
      return copy;
    });
  };

  // Toggle Width / Scaling on a Slot
  const handleToggleWidth = (slotIndex: 0 | 1 | 2) => {
    setSlots((prev) => {
      const copy = [...prev] as [SlotState, SlotState, SlotState];
      copy[slotIndex] = {
        ...copy[slotIndex],
        widthFactor: copy[slotIndex].widthFactor === "normal" ? "wide" : "normal",
      };
      return copy;
    });
  };

  // Move / Swap Slots Left or Right
  const handleSwapSlots = (fromIndex: 0 | 1 | 2, toIndex: 0 | 1 | 2) => {
    setSlots((prev) => {
      const copy = [...prev] as [SlotState, SlotState, SlotState];
      const temp = copy[fromIndex];
      copy[fromIndex] = copy[toIndex];
      copy[toIndex] = temp;
      return copy;
    });
    setActivePresetId("custom");
  };

  // Trigger Action Inside Widget
  const triggerWidgetAction = (message: string) => {
    setLiveActionFeedback(message);
    setTimeout(() => setLiveActionFeedback(null), 3500);
  };

  // Render simplified visual representation for any module
  const renderMiniModuleContent = (moduleId: AvailableModuleId) => {
    switch (moduleId) {
      case "telemetry":
        return (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="p-2 rounded bg-[#020502] border border-[#0d3815]">
                <span className="text-[10px] text-[#4ade80]/60 block uppercase">Snapdragon Core 7</span>
                <span className="text-sm font-bold text-[#39ff14] font-mono">3.18 GHz</span>
                <div className="w-full bg-[#0d3815] h-1.5 rounded mt-1 overflow-hidden">
                  <div className="bg-[#00ff66] h-full w-[78%]" />
                </div>
              </div>
              <div className="p-2 rounded bg-[#020502] border border-[#0d3815]">
                <span className="text-[10px] text-[#4ade80]/60 block uppercase">Knox Thermal Ceiling</span>
                <span className="text-sm font-bold text-[#ffffff] font-mono">39.4°C / 44.0°C</span>
                <div className="w-full bg-[#0d3815] h-1.5 rounded mt-1 overflow-hidden">
                  <div className="bg-[#ffdd00] h-full w-[65%]" />
                </div>
              </div>
            </div>

            <div className="p-2 rounded bg-[#020502] border border-[#0d3815] flex items-center justify-between text-[11px]">
              <div>
                <span className="text-[#86efac]/80 block">Active Profile:</span>
                <strong className="text-[#ffffff]">DeX Docked 8-Thread Max</strong>
              </div>
              <span className="text-[10px] px-2 py-0.5 rounded bg-[#002b0e] text-[#39ff14] border border-[#00ff66]/40 font-bold">
                STABLE
              </span>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[10px] text-[#4ade80]/60">RAM: 5.4 / 12.0 GB (WAL 256MB MMAP)</span>
              <button
                type="button"
                onClick={() => triggerWidgetAction("Hardware Telemetry refreshed: Cores pinned & thermal normal.")}
                className="px-2 py-0.5 rounded bg-[#001507] hover:bg-[#002b0e] text-[#00ff66] border border-[#0d3815] text-[10px] font-bold cursor-pointer"
              >
                Poll Sensors
              </button>
            </div>
          </div>
        );

      case "autonomous":
        return (
          <div className="space-y-3">
            <div className="p-2.5 rounded bg-[#020502] border border-[#0d3815] space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-[#86efac]">Adreno 740 OpenCL GPU:</span>
                <strong className="text-[#39ff14]">33 Layers Offloaded</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#86efac]">CPU Affinity Mask:</span>
                <strong className="text-[#ffffff] font-mono">0xF0 (Cores 4-7)</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#86efac]">Live Telemetry RPC:</span>
                <span className="text-[#00ff66] font-mono text-[10px]">127.0.0.1:8765 [LISTENING]</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[10px] text-[#39ff14] font-mono">Governor: OPTIMAL f(f(x))=f(x)</span>
              <button
                type="button"
                onClick={() => triggerWidgetAction("Autonomous Autotune triggered: GPU batch calibrated to 512.")}
                className="px-2 py-0.5 rounded bg-[#00ff66] text-[#000000] hover:bg-[#39ff14] text-[10px] font-bold cursor-pointer"
              >
                Trigger Autotune
              </button>
            </div>
          </div>
        );

      case "mesh_server":
        return (
          <div className="space-y-3">
            <div className="p-2.5 rounded bg-[#020502] border border-[#0d3815] space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-[#86efac]">WireGuard wg0 Mesh:</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#002b0e] text-[#39ff14] font-bold">ONLINE</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#86efac]">Cipher & PSK:</span>
                <strong className="text-[#ffffff] font-mono text-[10px]">Noise_IKpsk2 (256-bit)</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#86efac]">Master Peer (10.77.0.2):</span>
                <strong className="text-[#39ff14] font-mono">38ms Latency / 0% Loss</strong>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[10px] text-[#4ade80]/60">Keepalive: 25s (CGNAT safe)</span>
              <button
                type="button"
                onClick={() => triggerWidgetAction("Mesh Keepalive Ping sent across 10.77.0.0/24 subnet.")}
                className="px-2 py-0.5 rounded bg-[#001507] hover:bg-[#002b0e] text-[#00ff66] border border-[#0d3815] text-[10px] font-bold cursor-pointer"
              >
                Send Ping
              </button>
            </div>
          </div>
        );

      case "playbooks":
        return (
          <div className="space-y-3">
            <div className="p-2.5 rounded bg-[#020502] border border-[#0d3815] space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-[#86efac]">Governance Health:</span>
                <strong className="text-sm font-bold text-[#39ff14] font-mono">95.4%</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#86efac]">Active Operational Gaps:</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#002b0e] text-[#39ff14] font-bold">
                  0 Unresolved (Converged)
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#86efac]">Self-Healing Memory:</span>
                <span className="text-[#ffffff] text-[10px]">3 Peers Synced in SQLite</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[10px] text-[#4ade80]/60">Efficiency: +6.4% Joules / Inference</span>
              <button
                type="button"
                onClick={() => triggerWidgetAction("Self-healing sweep completed: Sockets verified, MTU verified.")}
                className="px-2 py-0.5 rounded bg-[#00ff66] text-[#000000] hover:bg-[#39ff14] text-[10px] font-bold cursor-pointer"
              >
                Run Healing Sweep
              </button>
            </div>
          </div>
        );

      case "auditor":
        return (
          <div className="space-y-3">
            <div className="p-2.5 rounded bg-[#020502] border border-[#0d3815] space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-[#86efac]">Dependencies Audited:</span>
                <strong className="text-[#ffffff]">4 Ecosystems (Cargo, Bionic, PyPI)</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#86efac]">Vulnerability Status:</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#261f00] text-[#ffdd00] border border-[#ffdd00]/40 font-bold">
                  3 Gaps Evaluated
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#86efac]">Knox Digital Asset Guard:</span>
                <strong className="text-[#39ff14] text-[10px]">Ed25519 Signed</strong>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[10px] text-[#ffdd00]">Top CVE: CVE-2024-38622 (CVSS 9.1)</span>
              <button
                type="button"
                onClick={() => triggerWidgetAction("CVE Dependency Rescan triggered: CISA KEV verified.")}
                className="px-2 py-0.5 rounded bg-[#001507] hover:bg-[#002b0e] text-[#00ff66] border border-[#0d3815] text-[10px] font-bold cursor-pointer"
              >
                Quick Rescan
              </button>
            </div>
          </div>
        );

      case "terminal":
        return (
          <div className="space-y-2">
            <div className="p-2 rounded bg-[#000000] border border-[#0d3815] text-[10px] font-mono text-[#d1fae5] space-y-0.5 max-h-24 overflow-y-auto">
              <div className="text-[#00ff66]">$ termux-wake-lock &amp;&amp; sv status yggdrasil-worker</div>
              <div className="text-[#86efac]/80">run: yggdrasil-worker: (pid 9142) 940s</div>
              <div className="text-[#00ff66]">$ taskset -p 0xf0 9142</div>
              <div className="text-[#39ff14]">pid 9142&apos;s current affinity mask: f0</div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[10px] text-[#4ade80]/60">Exit Code: 0 (OK)</span>
              <button
                type="button"
                onClick={() => triggerWidgetAction("Executed diagnostic: sqlite3 tasks.db PRAGMA journal_mode => wal")}
                className="px-2 py-0.5 rounded bg-[#001507] hover:bg-[#002b0e] text-[#00ff66] border border-[#0d3815] text-[10px] font-bold cursor-pointer"
              >
                Exec Probe
              </button>
            </div>
          </div>
        );

      case "project_builder":
        return (
          <div className="space-y-3">
            <div className="p-2.5 rounded bg-[#020502] border border-[#0d3815] space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-[#86efac]">Active Boilerplate:</span>
                <strong className="text-[#ffffff]">Rust POSIX CLI Crate</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#86efac]">Generated Files:</span>
                <strong className="text-[#39ff14]">5 Verified (Cargo.toml, main.rs)</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#86efac]">Target Root:</span>
                <code className="text-[#4ade80]/70 text-[10px]">$HOME/.yggdrasil/crates</code>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[10px] text-[#39ff14]">bionic libc / ARM64 ready</span>
              <button
                type="button"
                onClick={() => triggerWidgetAction("Project Scaffolding verified: 5 files checked.")}
                className="px-2 py-0.5 rounded bg-[#00ff66] text-[#000000] hover:bg-[#39ff14] text-[10px] font-bold cursor-pointer"
              >
                Verify Tree
              </button>
            </div>
          </div>
        );

      case "enhancements":
        return (
          <div className="space-y-3">
            <div className="p-2.5 rounded bg-[#020502] border border-[#0d3815] space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-[#86efac]">SQLite WAL Status:</span>
                <strong className="text-[#39ff14]">256MB MMAP Active</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#86efac]">Lock-Free POSIX SHM:</span>
                <strong className="text-[#ffffff]">/yggdrasil_shm0 (&lt;0.45µs)</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#86efac]">SIGHUP Hot-Reload:</span>
                <span className="text-[10px] text-[#00ff66] font-mono">PID Handover Armed</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[10px] text-[#4ade80]/60">Compactor: Scheduled @ 1000 pgs</span>
              <button
                type="button"
                onClick={() => triggerWidgetAction("SQLite WAL Truncated: PRAGMA wal_checkpoint(TRUNCATE) OK.")}
                className="px-2 py-0.5 rounded bg-[#00ff66] text-[#000000] hover:bg-[#39ff14] text-[10px] font-bold cursor-pointer"
              >
                Compact WAL
              </button>
            </div>
          </div>
        );

      case "validator":
        return (
          <div className="space-y-3">
            <div className="p-2.5 rounded bg-[#020502] border border-[#0d3815] space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-[#86efac]">Passed Invariant Rules:</span>
                <strong className="text-[#39ff14]">8 / 8 Strict Rules</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#86efac]">Zero-Container Rule:</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#002b0e] text-[#39ff14] font-bold">ENFORCED</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#86efac]">Blind Appends (&gt;&gt;):</span>
                <strong className="text-[#ffffff] text-[10px]">0 Prohibited Instances</strong>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[10px] text-[#39ff14]">Convergence: f(f(x))=f(x)</span>
              <button
                type="button"
                onClick={() => triggerWidgetAction("AST Invariants Lint passed: zero critical violations.")}
                className="px-2 py-0.5 rounded bg-[#00ff66] text-[#000000] hover:bg-[#39ff14] text-[10px] font-bold cursor-pointer"
              >
                Re-Lint Code
              </button>
            </div>
          </div>
        );

      case "canonical":
        return (
          <div className="space-y-3">
            <div className="p-2.5 rounded bg-[#020502] border border-[#0d3815] space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-[#86efac]">Templates in Vault:</span>
                <strong className="text-[#ffffff]">6 Production Scaffolds</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#86efac]">Active Template:</span>
                <span className="text-[#00ff66] text-[10px] font-mono">termux-runit-daemon</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#86efac]">Idempotency Check:</span>
                <strong className="text-[#39ff14] text-[10px]">Pre-verified 100%</strong>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[10px] text-[#4ade80]/60">Zero Placeholders Guaranteed</span>
              <button
                type="button"
                onClick={() => triggerWidgetAction("Scaffold Code staged into active buffer.")}
                className="px-2 py-0.5 rounded bg-[#001507] hover:bg-[#002b0e] text-[#00ff66] border border-[#0d3815] text-[10px] font-bold cursor-pointer"
              >
                Stage Scaffold
              </button>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div id="modular-widget-hud-container" className="space-y-3 font-mono text-xs">
      {/* HUD Control Bar: Presets Dropdown, Layout Mode, and Pinned State */}
      <div className="bg-[#020502] border border-[#0d3815] rounded p-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="relative w-6 h-6 rounded-full overflow-hidden border border-[#c084fc]/60 shadow-[0_0_8px_rgba(192,132,252,0.4)] shrink-0 bg-[#000000]">
              <Image
                src="/assets/aistudio/omni_brand_logo_1785525123390_0c113a30.jpg"
                alt="Runix Forge Sigil"
                fill
                className="object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
            <span className="text-xs font-bold text-[#ffffff] uppercase tracking-wider font-mono">
              Runix Forge 3-Slot HUD
            </span>
            <span className="text-[9px] px-1.5 py-0.2 rounded bg-[#001507] text-[#00ff66] border border-[#0d3815] font-bold">
              PLUG &amp; PLAY
            </span>
          </div>

          {/* 6 Presets Dropdown */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-[#4ade80]/70 hidden sm:inline">Preset:</span>
            <div className="relative">
              <select
                value={activePresetId}
                onChange={(e) => handleSelectPreset(e.target.value)}
                className="bg-[#001507] text-[#39ff14] border border-[#0d3815] hover:border-[#00ff66]/50 rounded px-2.5 py-1 text-xs font-mono font-bold appearance-none pr-7 focus:outline-none focus:border-[#00ff66] cursor-pointer"
              >
                {HUD_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id} className="bg-[#020502] text-[#d1fae5]">
                    {preset.name}
                  </option>
                ))}
                {activePresetId === "custom" && (
                  <option value="custom" className="bg-[#020502] text-[#ffdd00]">
                    Custom Plug &amp; Play Combination
                  </option>
                )}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-[#4ade80]/60 absolute right-2 top-2 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* HUD Layout & Action Controls */}
        <div className="flex items-center gap-2">
          {/* Layout Mode Selector */}
          <div className="flex items-center gap-1 bg-[#001507] p-0.5 rounded border border-[#0d3815]">
            <button
              type="button"
              onClick={() => setLayoutMode("3_col")}
              className={`p-1 rounded text-[10px] flex items-center gap-1 cursor-pointer transition-colors ${
                layoutMode === "3_col"
                  ? "bg-[#002b0e] text-[#00ff66] font-bold"
                  : "text-[#4ade80]/60 hover:text-[#86efac]"
              }`}
              title="3-Column Balanced Layout"
            >
              <Columns className="w-3 h-3" />
              <span className="hidden sm:inline">Balanced</span>
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode("focus_center")}
              className={`p-1 rounded text-[10px] flex items-center gap-1 cursor-pointer transition-colors ${
                layoutMode === "focus_center"
                  ? "bg-[#002b0e] text-[#00ff66] font-bold"
                  : "text-[#4ade80]/60 hover:text-[#86efac]"
              }`}
              title="Focus Center (1-2-1 Ratio)"
            >
              <Maximize2 className="w-3 h-3" />
              <span className="hidden sm:inline">Focus</span>
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode("stacked")}
              className={`p-1 rounded text-[10px] flex items-center gap-1 cursor-pointer transition-colors ${
                layoutMode === "stacked"
                  ? "bg-[#002b0e] text-[#00ff66] font-bold"
                  : "text-[#4ade80]/60 hover:text-[#86efac]"
              }`}
              title="Stacked Vertical Layout"
            >
              <Sliders className="w-3 h-3" />
              <span className="hidden sm:inline">Stack</span>
            </button>
          </div>

          {/* Persistent Pin Toggle */}
          <button
            type="button"
            onClick={() => setIsPersistentPinned(!isPersistentPinned)}
            className={`px-2 py-1 rounded text-[10px] font-mono flex items-center gap-1 border transition-colors cursor-pointer ${
              isPersistentPinned
                ? "bg-[#002b0e] text-[#39ff14] border-[#00ff66]/50"
                : "bg-[#001507] text-[#4ade80]/60 border-[#0d3815]"
            }`}
            title="Toggle Persistent Visibility"
          >
            <Lock className="w-3 h-3" />
            <span className="hidden sm:inline">{isPersistentPinned ? "Pinned" : "Floating"}</span>
          </button>
        </div>
      </div>

      {/* Action Feedback Banner */}
      {liveActionFeedback && (
        <div className="p-2.5 bg-[#002b0e] border border-[#00ff66] rounded flex items-center gap-2 text-xs text-[#d1fae5] animate-fadeIn">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#39ff14] shrink-0" />
          <span>{liveActionFeedback}</span>
        </div>
      )}

      {/* 3 Simultaneous Coexisting Module Slots */}
      <div
        className={`grid gap-3 transition-all ${
          layoutMode === "stacked"
            ? "grid-cols-1"
            : layoutMode === "focus_center"
            ? "grid-cols-1 md:grid-cols-4"
            : "grid-cols-1 md:grid-cols-3"
        }`}
      >
        {slots.map((slot, index) => {
          const slotIdx = index as 0 | 1 | 2;
          const moduleDef = MODULE_REGISTRY[slot.moduleId];
          const Icon = moduleDef.icon;

          // Compute column span under focus_center mode
          const colSpanClass =
            layoutMode === "focus_center"
              ? slotIdx === 1
                ? "md:col-span-2"
                : "md:col-span-1"
              : slot.widthFactor === "wide" && layoutMode === "3_col"
              ? "md:col-span-2"
              : "md:col-span-1";

          return (
            <div
              key={slotIdx}
              className={`bg-[#001507] border border-[#0d3815] rounded flex flex-col justify-between transition-all ${colSpanClass} ${
                slot.isCollapsed ? "h-auto" : "min-h-[220px]"
              }`}
            >
              {/* Slot Header Bar */}
              <div className="bg-[#020502] border-b border-[#0d3815] p-2 flex items-center justify-between gap-1 select-none">
                <div className="flex items-center gap-2 min-w-0">
                  <MatrixTooltip
                    title={moduleDef.name}
                    description={moduleDef.description}
                    category={moduleDef.category}
                    directTabId={slot.moduleId}
                    iconId={slot.moduleId}
                    guidancePrompt={`Explain the operational role, key invariants, and troubleshooting commands for the ${moduleDef.name} component.`}
                  >
                    <div className="w-5 h-5 rounded bg-[#001507] border border-[#0d3815] hover:border-[#00ff66] flex items-center justify-center text-[#00ff66] shrink-0 cursor-pointer">
                      <Icon className="w-3 h-3" />
                    </div>
                  </MatrixTooltip>

                  {/* Plug-and-Play Module Dropdown for this Slot */}
                  <div className="relative min-w-0">
                    <select
                      value={slot.moduleId}
                      onChange={(e) =>
                        handleUpdateSlotModule(slotIdx, e.target.value as AvailableModuleId)
                      }
                      className="bg-transparent text-[#ffffff] font-bold text-xs truncate max-w-[140px] sm:max-w-[170px] appearance-none pr-4 focus:outline-none cursor-pointer hover:text-[#00ff66]"
                    >
                      {Object.values(MODULE_REGISTRY).map((mod) => (
                        <option
                          key={mod.id}
                          value={mod.id}
                          className="bg-[#020502] text-[#d1fae5] py-1"
                        >
                          {mod.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3 h-3 text-[#4ade80]/60 absolute right-0 top-1 pointer-events-none" />
                  </div>
                </div>

                {/* Slot Window Controls: Swap Left, Swap Right, Expand/Width, Collapse, Jump */}
                <div className="flex items-center gap-1 shrink-0">
                  {/* Swap Left */}
                  {slotIdx > 0 && (
                    <button
                      type="button"
                      onClick={() => handleSwapSlots(slotIdx, (slotIdx - 1) as 0 | 1 | 2)}
                      className="p-1 text-[#4ade80]/60 hover:text-[#ffffff] rounded hover:bg-[#001507] cursor-pointer"
                      title="Move Slot Left"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {/* Swap Right */}
                  {slotIdx < 2 && (
                    <button
                      type="button"
                      onClick={() => handleSwapSlots(slotIdx, (slotIdx + 1) as 0 | 1 | 2)}
                      className="p-1 text-[#4ade80]/60 hover:text-[#ffffff] rounded hover:bg-[#001507] cursor-pointer"
                      title="Move Slot Right"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {/* Width Scale Toggle */}
                  <button
                    type="button"
                    onClick={() => handleToggleWidth(slotIdx)}
                    className="p-1 text-[#4ade80]/60 hover:text-[#39ff14] rounded hover:bg-[#001507] cursor-pointer hidden sm:block"
                    title="Scale Slot Width"
                  >
                    <ArrowRightLeft className="w-3 h-3" />
                  </button>

                  {/* Collapse / Expand Toggle */}
                  <button
                    type="button"
                    onClick={() => handleToggleCollapse(slotIdx)}
                    className="p-1 text-[#4ade80]/60 hover:text-[#ffffff] rounded hover:bg-[#001507] cursor-pointer"
                    title={slot.isCollapsed ? "Expand Slot" : "Collapse Slot"}
                  >
                    {slot.isCollapsed ? (
                      <Maximize2 className="w-3 h-3" />
                    ) : (
                      <Minimize2 className="w-3 h-3" />
                    )}
                  </button>

                  {/* Jump to Full View */}
                  {onNavigateToTab && (
                    <button
                      type="button"
                      onClick={() => onNavigateToTab(slot.moduleId)}
                      className="p-1 text-[#4ade80]/60 hover:text-[#00ff66] rounded hover:bg-[#001507] cursor-pointer"
                      title="Jump to Full Tab View"
                    >
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              {/* Slot Body: Simplified Visual Representation */}
              {!slot.isCollapsed ? (
                <div className="p-3 flex-1 flex flex-col justify-between">
                  {renderMiniModuleContent(slot.moduleId)}

                  {/* Slot Footer Meta */}
                  <div className="mt-2 pt-2 border-t border-[#0d3815]/60 flex items-center justify-between text-[10px] text-[#4ade80]/60">
                    <span className="uppercase">{moduleDef.category}</span>
                    <span className="font-mono text-[#00ff66]">Slot {slotIdx + 1} / 3</span>
                  </div>
                </div>
              ) : (
                <div className="p-2 text-[10px] text-[#4ade80]/60 flex items-center justify-between">
                  <span>Collapsed ({moduleDef.name})</span>
                  <button
                    type="button"
                    onClick={() => handleToggleCollapse(slotIdx)}
                    className="text-[#00ff66] underline cursor-pointer"
                  >
                    Expand
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
