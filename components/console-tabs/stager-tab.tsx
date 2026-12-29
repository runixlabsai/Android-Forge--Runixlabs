"use client";

import React from "react";
import { Check, Copy, Package, RefreshCw } from "lucide-react";
import { generateGreyMatrixStager } from "@/lib/forge-data";

interface StagerTabProps {
  taskId: string;
  setTaskId: (val: string) => void;
  targetPath: string;
  setTargetPath: (val: string) => void;
  payload: string;
  setPayload: (val: string) => void;
  script: string;
  setScript: (val: string) => void;
  copiedId: string | null;
  onCopy: (text: string, id: string) => void;
}

export function StagerTab({
  taskId,
  setTaskId,
  targetPath,
  setTargetPath,
  payload,
  setPayload,
  script,
  setScript,
  copiedId,
  onCopy,
}: StagerTabProps) {
  return (
    <div id="stager-view" className="space-y-4 max-w-7xl mx-auto">
      <div className="bg-[#020502] border border-[#0d3815] rounded p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#ffffff] flex items-center gap-1.5">
            <Package className="w-3.5 h-3.5 text-[#00ff66]" />
            Grey_Matrix Quarantine Stager Packager
          </h3>
          <p className="text-[11px] text-[#4ade80]/70 font-mono">
            Wraps any payload into a self-extracting deployment wrapper with SHA-256 integrity, syntax check, and atomic promotion.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setScript(generateGreyMatrixStager(payload, targetPath, taskId))}
          className="px-3 py-1 rounded bg-[#00ff66] hover:bg-[#39ff14] text-[#000000] font-bold text-xs flex items-center gap-1 cursor-pointer"
        >
          <RefreshCw className="w-3 h-3" />
          Regenerate Stager
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 space-y-3">
          <div className="bg-[#020502] border border-[#0d3815] rounded p-3 space-y-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#86efac]">Task Deduplication Key</label>
              <input
                type="text"
                value={taskId}
                onChange={(e) => setTaskId(e.target.value)}
                className="w-full bg-[#001507] border border-[#0d3815] rounded px-2.5 py-1 text-xs text-[#ffffff] font-mono"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#86efac]">Target Destination Path</label>
              <input
                type="text"
                value={targetPath}
                onChange={(e) => setTargetPath(e.target.value)}
                className="w-full bg-[#001507] border border-[#0d3815] rounded px-2.5 py-1 text-xs text-[#ffffff] font-mono"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#86efac]">Payload to Embed</label>
              <textarea
                value={payload}
                onChange={(e) => setPayload(e.target.value)}
                rows={12}
                className="w-full bg-[#001507] border border-[#0d3815] rounded p-2.5 text-xs text-[#d1fae5] font-mono leading-relaxed focus:outline-none resize-none"
              />
            </div>
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="bg-[#020502] border border-[#0d3815] rounded overflow-hidden flex flex-col h-full min-h-[460px]">
            <div className="p-2.5 border-b border-[#0d3815] bg-[#040e06] flex items-center justify-between text-xs">
              <span className="font-bold text-[#ffffff]">Self-Extracting Quarantine Stager</span>
              <button
                type="button"
                onClick={() => onCopy(script, "stager_copy")}
                className="px-2 py-0.5 rounded bg-[#001507] text-[11px] text-[#ffffff] border border-[#0d3815] flex items-center gap-1 cursor-pointer"
              >
                {copiedId === "stager_copy" ? (
                  <Check className="w-3 h-3 text-[#39ff14]" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                Copy Stager Script
              </button>
            </div>
            <div className="p-3 bg-[#000000] flex-1 overflow-auto max-h-[550px]">
              <pre className="text-xs text-[#d1fae5] font-mono leading-relaxed whitespace-pre selection:bg-[#00ff66]/20">
                {script}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
