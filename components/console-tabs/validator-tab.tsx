"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, ShieldCheck } from "lucide-react";
import type { ValidationRuleResult } from "@/lib/forge-data";

interface ValidatorTabProps {
  input: string;
  setInput: (val: string) => void;
  results: ValidationRuleResult[];
  passedCount: number;
  criticalFails: number;
  onRunValidation: (code: string) => void;
}

export function ValidatorTab({
  input,
  setInput,
  results,
  passedCount,
  criticalFails,
  onRunValidation,
}: ValidatorTabProps) {
  return (
    <div id="validator-view" className="space-y-4 max-w-7xl mx-auto">
      <div className="bg-[#020502] border border-[#0d3815] rounded p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#ffffff] flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#00ff66]" />
            Architectural Invariants &amp; Rules Linter
          </h3>
          <p className="text-[11px] text-[#4ade80]/70 font-mono">
            Validates scripts against zero-container, run-many idempotency, and battery survivability rules.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono">
          <span className="px-2 py-0.5 rounded bg-[#001507] text-[#00ff66] border border-[#0d3815]">
            Passed: {passedCount} / {results.length}
          </span>
          {criticalFails > 0 && (
            <span className="px-2 py-0.5 rounded bg-[#260000] text-[#ef4444] border border-[#b91c1c]">
              Critical Violations: {criticalFails}
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-[#86efac]">
            <span>Script Under Inspection</span>
            <button
              type="button"
              onClick={() => onRunValidation(input)}
              className="px-2 py-0.5 rounded bg-[#00ff66] text-[#000000] text-[11px] font-bold cursor-pointer"
            >
              Run Lint
            </button>
          </div>
          <textarea
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              onRunValidation(e.target.value);
            }}
            rows={20}
            className="w-full bg-[#020502] border border-[#0d3815] rounded p-3 text-xs text-[#d1fae5] font-mono leading-relaxed focus:outline-none focus:border-[#00ff66] resize-none"
          />
        </div>

        <div className="lg:col-span-7 space-y-2">
          <div className="text-xs font-bold text-[#ffffff] px-1">Invariant Evaluation Results</div>
          <div className="space-y-2 max-h-[600px] overflow-y-auto">
            {results.map((result) => (
              <div
                key={result.ruleId}
                className={`p-3 rounded border text-xs font-mono transition-colors ${
                  result.passed
                    ? "bg-[#001507] border-[#0d3815] text-[#d1fae5]"
                    : result.severity === "critical"
                    ? "bg-[#260000] border-[#b91c1c] text-[#fca5a5]"
                    : "bg-[#261f00] border-[#ffdd00]/40 text-[#fde68a]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold">
                    {result.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-[#39ff14] shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-[#ef4444] shrink-0" />
                    )}
                    <span>{result.name}</span>
                  </div>
                  <span
                    className={`text-[9px] uppercase px-1.5 py-0.2 rounded border ${
                      result.passed
                        ? "bg-[#002b0e] text-[#00ff66] border-[#00ff66]/30"
                        : "bg-[#260000] text-[#ef4444] border-[#b91c1c]"
                    }`}
                  >
                    {result.passed ? "PASSED" : result.severity}
                  </span>
                </div>

                <p className="text-[11px] text-[#4ade80]/80 mt-1 pl-6">{result.detail}</p>

                {!result.passed && result.suggestion && (
                  <div className="mt-2 pl-6 text-[10px] text-[#ffdd00] bg-[#020502] p-1.5 rounded border border-[#0d3815]">
                    Recommended Fix: {result.suggestion}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
