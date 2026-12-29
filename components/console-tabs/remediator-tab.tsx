"use client";

import React from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  GitCompare,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { remediateScriptIdempotency, type RemediationResult } from "@/lib/forge-data";
import { MatrixTooltip } from "../matrix-tooltip";

interface RemediatorTabProps {
  input: string;
  setInput: (val: string) => void;
  result: RemediationResult | null;
  setResult: (res: RemediationResult | null) => void;
  patchAppliedMessage: string | null;
  onQuickHeal: () => void;
  onDeployAllPatches: () => void;
  copiedId: string | null;
  onCopy: (text: string, id: string) => void;
}

export function RemediatorTab({
  input,
  setInput,
  result,
  setResult,
  patchAppliedMessage,
  onQuickHeal,
  onDeployAllPatches,
  copiedId,
  onCopy,
}: RemediatorTabProps) {
  return (
    <div id="remediator-view" className="space-y-4 max-w-7xl mx-auto">
      <div className="bg-[#020502] border border-[#0d3815] rounded p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#ffffff] flex items-center gap-1.5">
              <GitCompare className="w-3.5 h-3.5 text-[#00ff66]" />
              Idempotency Auto-Remediator (AST Patcher)
            </h3>
            <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#001507] text-[#00ff66] border border-[#0d3815] font-mono">
              f(f(x))=f(x)
            </span>
          </div>
          <p className="text-[11px] text-[#4ade80]/70 font-mono">
            Converts non-idempotent scripts into atomic, idempotent operations with signal trapping and existence gates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <MatrixTooltip
            title="Quick Heal"
            description="Directly injects existence gates, traps, and atomic swaps into active code."
            category="REMEDIATION"
          >
            <button
              type="button"
              onClick={onQuickHeal}
              className="px-3 py-1 rounded bg-[#dc2626] hover:bg-[#ef4444] text-[#ffffff] font-bold text-xs flex items-center gap-1.5 shadow-md shadow-[#dc2626]/20 cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" />
              Quick Heal
            </button>
          </MatrixTooltip>

          <MatrixTooltip
            title="Deploy All Patches"
            description="Applies all AST invariant patches to buffer for immediate promotion."
            category="REMEDIATION"
          >
            <button
              type="button"
              onClick={onDeployAllPatches}
              className="px-3 py-1 rounded bg-[#dc2626] hover:bg-[#ef4444] text-[#ffffff] font-bold text-xs flex items-center gap-1.5 shadow-md shadow-[#dc2626]/20 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Deploy All Patches
            </button>
          </MatrixTooltip>
        </div>
      </div>

      {patchAppliedMessage && (
        <div className="p-2.5 rounded bg-[#001507] border border-[#00ff66]/60 text-xs text-[#00ff66] flex items-center gap-2 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-[#39ff14]" />
          <span>{patchAppliedMessage}</span>
        </div>
      )}

      {result && (
        <div className="bg-[#020502] border border-[#0d3815] rounded p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[#ffffff]">
              AST Remediation Analysis ({result.changesApplied.length} Invariant Patches Generated)
            </span>
            <span className="text-[10px] text-[#39ff14] font-mono">Status: f(f(x))=f(x) Ready</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {result.changesApplied.map((change, idx) => (
              <div
                key={idx}
                className="p-2 rounded border text-[11px] font-mono bg-[#040e06] border-[#0d3815] text-[#86efac]"
              >
                <div className="font-bold text-[#00ff66]">Patch #{idx + 1}</div>
                <div className="text-[10px] mt-0.5 text-[#d1fae5]">{change}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#020502] border border-[#0d3815] rounded overflow-hidden flex flex-col">
          <div className="p-2.5 border-b border-[#0d3815] bg-[#260000] flex items-center justify-between text-xs">
            <span className="font-bold text-[#fca5a5] flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-[#ef4444]" />
              Original Fragile Code (Non-Idempotent)
            </span>
          </div>
          <textarea
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setResult(remediateScriptIdempotency(e.target.value, "worker.sh"));
            }}
            rows={18}
            className="w-full bg-[#000000] p-3 text-xs text-[#fca5a5] font-mono leading-relaxed focus:outline-none resize-none"
          />
        </div>

        <div className="bg-[#020502] border border-[#0d3815] rounded overflow-hidden flex flex-col">
          <div className="p-2.5 border-b border-[#0d3815] bg-[#001507] flex items-center justify-between text-xs">
            <span className="font-bold text-[#00ff66] flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#39ff14]" />
              Remediated Idempotent Code (f(f(x))=f(x))
            </span>
            {result && (
              <button
                type="button"
                onClick={() => onCopy(result.remediatedCode, "remediated_copy")}
                className="px-2 py-0.5 rounded bg-[#040e06] text-[11px] text-[#ffffff] border border-[#0d3815] flex items-center gap-1 cursor-pointer"
              >
                {copiedId === "remediated_copy" ? (
                  <Check className="w-3 h-3 text-[#39ff14]" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                Copy
              </button>
            )}
          </div>
          <div className="p-3 bg-[#000000] flex-1 overflow-auto max-h-[460px]">
            <pre className="text-xs text-[#d1fae5] font-mono leading-relaxed whitespace-pre selection:bg-[#00ff66]/20">
              {result?.remediatedCode}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
