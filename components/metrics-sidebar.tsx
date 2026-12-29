"use client";

import React, { useState } from "react";
import { Cpu, Smartphone, Server, Database, ShieldCheck, Zap, RefreshCw, Activity, Terminal, Radio, Lock, CheckCircle2 } from "lucide-react";
import { MatrixTooltip } from "./matrix-tooltip";

interface MetricsSidebarProps {
  onClose?: () => void;
}

export function MetricsSidebar({ onClose }: MetricsSidebarProps) {
  const [dexDocked, setDexDocked] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = () => {
    setIsRefreshing(true);
    setTimeout(() => setIsRefreshing(false), 500);
  };

  return (
    <div id="metrics-sidebar-module" className="bg-[#020502] border-l border-[#0d3815] w-[min(21rem,92vw)] md:w-80 h-full flex flex-col font-mono text-xs text-[#d1fae5]">
      {/* Sidebar Header */}
      <div className="p-3 border-b border-[#0d3815] bg-[#040e06] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-[#00ff66]" />
          <span className="font-bold uppercase tracking-wider text-[#ffffff] text-xs">
            Telemetry
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleRefresh}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded hover:bg-[#001507] text-[#4ade80] hover:text-[#00ff66] transition-colors cursor-pointer"
            title="Poll Node Metrics"
            aria-label="Refresh telemetry metrics"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? "animate-spin text-[#00ff66]" : ""}`} />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded text-sm text-[#4ade80]/70 hover:text-[#ffffff] hover:bg-[#001507] cursor-pointer"
              aria-label="Close telemetry panel"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Telemetry Panels */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {/* Node 1: Edge Recovery Node (Samsung Galaxy Tab S9) */}
        <div className="bg-[#001507] border border-[#0d3815] rounded p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-[#00ff66]" />
              <span className="font-bold text-[#ffffff]">Edge Node (Tab S9)</span>
            </div>
            <span className="text-[9px] px-1.5 py-0.2 rounded bg-[#001f0a] text-[#39ff14] border border-[#0d3815]">
              ARM64 BARE-METAL
            </span>
          </div>

          <div className="space-y-1 text-[11px]">
            <div className="flex justify-between text-[#86efac]">
              <span>SoC:</span>
              <span className="text-[#ffffff]">Snapdragon 8 Gen 2</span>
            </div>
            <div className="flex justify-between text-[#86efac]">
              <span>Cortex-X3:</span>
              <span className="text-[#ffffff]">3.36 GHz Prime</span>
            </div>
            <div className="flex justify-between text-[#86efac]">
              <span>RAM (LPDDR5X):</span>
              <span className="text-[#ffffff]">12 GB (4.2 GB used)</span>
            </div>
            <div className="flex justify-between text-[#86efac]">
              <span>Runtime Boundaries:</span>
              <span className="text-[#39ff14]">Zero-PRoot / Native POSIX</span>
            </div>
          </div>

          {/* DeX / Battery Governor Toggle */}
          <div className="pt-2 border-t border-[#0d3815] space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#86efac]">DeX Governor:</span>
              <button
                type="button"
                onClick={() => setDexDocked(!dexDocked)}
                className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors cursor-pointer border ${
                  dexDocked
                    ? "bg-[#002b0e] text-[#00ff66] border-[#00ff66]/40"
                    : "bg-[#261f00] text-[#ffdd00] border-[#ffdd00]/40"
                }`}
              >
                {dexDocked ? "DeX AC Docked (8T)" : "Battery Mode (4T)"}
              </button>
            </div>
            <p className="text-[10px] text-[#4ade80]/60 leading-tight">
              {dexDocked
                ? "Full Snapdragon octa-core allocation for llama.cpp batch inference."
                : "Throttled to 4 performance cores to preserve battery and thermal stability."}
            </p>
          </div>
        </div>

        {/* Persistent Storage Engine */}
        <div className="bg-[#001507] border border-[#0d3815] rounded p-3 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-[#00ff66]" />
              <span className="font-bold text-[#ffffff]">SQLite WAL & MMAP</span>
            </div>
            <span className="text-[9px] px-1.5 py-0.2 rounded bg-[#001f0a] text-[#86efac] border border-[#0d3815]">
              EMBEDDED
            </span>
          </div>

          <div className="space-y-1.5 text-[11px]">
            <div className="flex justify-between">
              <span className="text-[#86efac]">Journal Mode:</span>
              <span className="text-[#39ff14] font-bold">WAL</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#86efac]">Memory Map Buffer:</span>
              <span className="text-[#ffffff]">256 MB (268,435,456 B)</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#86efac]">Sync Pragma:</span>
              <span className="text-[#ffffff]">NORMAL (Zero locks)</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#86efac]">WAL Compaction:</span>
              <span className="text-[#39ff14]">TRUNCATE (Auto-Sweep)</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#86efac]">Deduplication:</span>
              <span className="text-[#39ff14]">idempotency_key UNIQUE</span>
            </div>
          </div>
        </div>

        {/* Enhancements Hardware Telemetry */}
        <div className="bg-[#001507] border border-[#0d3815] rounded p-3 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-[#00ff66]" />
              <span className="font-bold text-[#ffffff]">Snap-Governor & SHM</span>
            </div>
            <span className="text-[9px] px-1.5 py-0.2 rounded bg-[#001f0a] text-[#39ff14] border border-[#0d3815]">
              OPTIMIZED
            </span>
          </div>

          <div className="space-y-1.5 text-[11px]">
            <div className="flex justify-between">
              <span className="text-[#86efac]">CPU Pinning Mask:</span>
              <span className="text-[#39ff14] font-bold">0xF0 (Cores 4-7)</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#86efac]">CFS Migration Jitter:</span>
              <span className="text-[#39ff14]">0.0% (Zero Jitter)</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#86efac]">Zero-Copy SHM Ring:</span>
              <span className="text-[#ffffff]">/yggdrasil_shm0 (1MB)</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#86efac]">Dead-Man Watchdog:</span>
              <span className="text-[#39ff14]">Active (30s heartbeat)</span>
            </div>
          </div>
        </div>

        {/* Process Supervision & IPC */}
        <div className="bg-[#001507] border border-[#0d3815] rounded p-3 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 text-[#00ff66]" />
              <span className="font-bold text-[#ffffff]">Supervision & Sockets</span>
            </div>
            <span className="text-[9px] px-1.5 py-0.2 rounded bg-[#001f0a] text-[#86efac] border border-[#0d3815]">
              ACTIVE
            </span>
          </div>

          <div className="space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-[#86efac]">termux-wake-lock:</span>
              <span className="text-[#39ff14] flex items-center gap-1">
                <Lock className="w-3 h-3" /> ACQUIRED
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#86efac]">Init Supervisor:</span>
              <span className="text-[#ffffff]">termux-services (runit)</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#86efac]">UDS Socket:</span>
              <span className="text-[#86efac] text-[10px]">/tmp/llama_edge.sock</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#86efac]">POSIX Traps:</span>
              <span className="text-[#39ff14]">SIGTERM, SIGINT, SIGHUP</span>
            </div>
          </div>
        </div>

        {/* Master Node (HP 470 G9) */}
        <div className="bg-[#001507] border border-[#0d3815] rounded p-3 space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Server className="w-3.5 h-3.5 text-[#86efac]" />
              <span className="font-bold text-[#ffffff]">Master Node (HP 470 G9)</span>
            </div>
            <span className="text-[9px] px-1.5 py-0.2 rounded bg-[#001f0a] text-[#86efac] border border-[#0d3815]">
              UBUNTU LINUX
            </span>
          </div>
          <div className="text-[11px] space-y-1 text-[#86efac]">
            <div className="flex justify-between">
              <span>OS:</span>
              <span className="text-[#ffffff]">Ubuntu 24.04 LTS</span>
            </div>
            <div className="flex justify-between">
              <span>Supervision:</span>
              <span className="text-[#ffffff]">Systemd User Units</span>
            </div>
            <div className="flex justify-between">
              <span>Status:</span>
              <span className="text-[#39ff14]">Online (Loopback bridge)</span>
            </div>
          </div>
        </div>
      </div>

      {/* Footer Status Line */}
      <div className="p-2.5 border-t border-[#0d3815] bg-[#040e06] text-[10px] text-[#4ade80]/60 flex items-center justify-between">
        <span>f(f(x)) = f(x) INVARIANT</span>
        <span className="text-[#00ff66]">100% IDEMPOTENT</span>
      </div>
    </div>
  );
}
