"use client";

import React from "react";
import { ArrowLeftRight, Check, Copy, RefreshCw } from "lucide-react";
import { CANONICAL_SCAFFOLDS, type TranspilerResult } from "@/lib/forge-data";

interface TranspilerTabProps {
  direction: "systemd_to_runit" | "runit_to_systemd";
  setDirection: (dir: "systemd_to_runit" | "runit_to_systemd") => void;
  input: string;
  setInput: (val: string) => void;
  daemonName: string;
  setDaemonName: (val: string) => void;
  activeScript: "primary" | "companion";
  setActiveScript: (val: "primary" | "companion") => void;
  result: TranspilerResult | null;
  onExecute: () => void;
  copiedId: string | null;
  onCopy: (text: string, id: string) => void;
}

export function TranspilerTab({
  direction,
  setDirection,
  input,
  setInput,
  daemonName,
  setDaemonName,
  activeScript,
  setActiveScript,
  result,
  onExecute,
  copiedId,
  onCopy,
}: TranspilerTabProps) {
  return (
    <div id="transpiler-view" className="space-y-4 max-w-7xl mx-auto">
      <div className="bg-[#020502] border border-[#0d3815] rounded p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#ffffff] flex items-center gap-1.5">
            <ArrowLeftRight className="w-3.5 h-3.5 text-[#00ff66]" />
            Systemd ⇄ Runit Transpiler &amp; FHS Path Normalizer
          </h3>
          <p className="text-[11px] text-[#4ade80]/70 font-mono">
            Converts Ubuntu systemd units into Termux runit services (with wake-lock, loggers &amp; $PREFIX path mapping), and vice versa.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center bg-[#001507] border border-[#0d3815] rounded p-0.5 text-xs">
            <button
              type="button"
              onClick={() => {
                setDirection("systemd_to_runit");
                setInput(CANONICAL_SCAFFOLDS[3].code);
              }}
              className={`px-2 py-1 rounded cursor-pointer ${
                direction === "systemd_to_runit"
                  ? "bg-[#00ff66] text-[#000000] font-bold"
                  : "text-[#4ade80]/70"
              }`}
            >
              Systemd → Runit
            </button>
            <button
              type="button"
              onClick={() => {
                setDirection("runit_to_systemd");
                setInput(CANONICAL_SCAFFOLDS[0].code);
              }}
              className={`px-2 py-1 rounded cursor-pointer ${
                direction === "runit_to_systemd"
                  ? "bg-[#00ff66] text-[#000000] font-bold"
                  : "text-[#4ade80]/70"
              }`}
            >
              Runit → Systemd
            </button>
          </div>

          <button
            type="button"
            onClick={onExecute}
            className="px-3 py-1 rounded bg-[#00ff66] hover:bg-[#39ff14] text-[#000000] font-bold text-xs flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            Transpile
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-[#86efac]">
            <span>{direction === "systemd_to_runit" ? "Input: Systemd Unit" : "Input: Runit Script"}</span>
            <input
              type="text"
              value={daemonName}
              onChange={(e) => setDaemonName(e.target.value)}
              placeholder="service-name"
              className="bg-[#001507] border border-[#0d3815] rounded px-2 py-0.5 text-xs text-[#ffffff] w-36 font-mono"
            />
          </div>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            rows={20}
            className="w-full bg-[#020502] border border-[#0d3815] rounded p-3 text-xs text-[#d1fae5] font-mono leading-relaxed focus:outline-none focus:border-[#00ff66] resize-none"
          />
        </div>

        <div className="lg:col-span-7">
          <div className="bg-[#020502] border border-[#0d3815] rounded overflow-hidden flex flex-col h-full min-h-[460px]">
            <div className="p-2.5 border-b border-[#0d3815] bg-[#040e06] flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-bold text-[#ffffff]">Transpiled Result</span>
                {result?.companionScript && (
                  <div className="flex items-center bg-[#001507] border border-[#0d3815] rounded p-0.5 text-[10px]">
                    <button
                      type="button"
                      onClick={() => setActiveScript("primary")}
                      className={`px-1.5 py-0.5 rounded cursor-pointer ${
                        activeScript === "primary"
                          ? "bg-[#00ff66] text-[#000000] font-bold"
                          : "text-[#4ade80]/70"
                      }`}
                    >
                      service/run
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveScript("companion")}
                      className={`px-1.5 py-0.5 rounded cursor-pointer ${
                        activeScript === "companion"
                          ? "bg-[#00ff66] text-[#000000] font-bold"
                          : "text-[#4ade80]/70"
                      }`}
                    >
                      service/log/run
                    </button>
                  </div>
                )}
              </div>

              {result && (
                <button
                  type="button"
                  onClick={() =>
                    onCopy(
                      activeScript === "primary"
                        ? result.primaryScript.content
                        : result.companionScript?.content || "",
                      "transpile_copy"
                    )
                  }
                  className="px-2 py-0.5 rounded bg-[#001507] text-[11px] text-[#ffffff] border border-[#0d3815] flex items-center gap-1 cursor-pointer"
                >
                  {copiedId === "transpile_copy" ? (
                    <Check className="w-3 h-3 text-[#39ff14]" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  Copy
                </button>
              )}
            </div>

            <div className="p-3 bg-[#000000] flex-1 overflow-auto max-h-[550px]">
              {result ? (
                <pre className="text-xs text-[#d1fae5] font-mono leading-relaxed whitespace-pre selection:bg-[#00ff66]/20">
                  {activeScript === "primary"
                    ? result.primaryScript.content
                    : result.companionScript?.content || ""}
                </pre>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
