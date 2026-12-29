"use client";

import React, { createContext, useContext, useState, useRef, ReactNode } from "react";
import {
  Brain,
  Sparkles,
  ExternalLink,
  Copy,
  Check,
  Terminal,
  Activity,
  X,
  Info,
} from "lucide-react";

export interface TooltipActionData {
  title: string;
  description: string;
  category?: string;
  iconId?: string;
  directTabId?: string;
  quickCommands?: string[];
  guidancePrompt?: string;
}

interface TooltipPosition {
  x: number;
  y: number;
  placement: "bottom" | "top";
}

interface TooltipContextType {
  showTooltip: (data: TooltipActionData & { targetRect?: DOMRect }) => void;
  hideTooltip: () => void;
  openAiGuidance: (topic: { title: string; category?: string; iconId?: string; prompt?: string; directTabId?: string }) => void;
  navigateToTab?: (tabId: string) => void;
  setNavigateHandler: (handler: (tabId: string) => void) => void;
  setAiGuidanceHandler: (handler: (topic: { title: string; category?: string; iconId?: string; prompt?: string; directTabId?: string }) => void) => void;
}

const TooltipContext = createContext<TooltipContextType>({
  showTooltip: () => {},
  hideTooltip: () => {},
  openAiGuidance: () => {},
  setNavigateHandler: () => {},
  setAiGuidanceHandler: () => {},
});

export const useMatrixTooltip = () => useContext(TooltipContext);

export function TooltipProvider({ children }: { children: ReactNode }) {
  const [activeTooltip, setActiveTooltip] = useState<(TooltipActionData & { visible: boolean }) | null>(null);
  const [position, setPosition] = useState<TooltipPosition>({ x: 0, y: 0, placement: "bottom" });
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const navigateHandlerRef = useRef<((tabId: string) => void) | undefined>(undefined);
  const aiGuidanceHandlerRef = useRef<((topic: { title: string; category?: string; iconId?: string; prompt?: string; directTabId?: string }) => void) | undefined>(undefined);
  const hideTimerRef = useRef<NodeJS.Timeout | null>(null);

  const setNavigateHandler = (handler: (tabId: string) => void) => {
    navigateHandlerRef.current = handler;
  };

  const setAiGuidanceHandler = (handler: (topic: { title: string; category?: string; iconId?: string; prompt?: string; directTabId?: string }) => void) => {
    aiGuidanceHandlerRef.current = handler;
  };

  const showTooltip = (data: TooltipActionData & { targetRect?: DOMRect }) => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }

    if (data.targetRect) {
      const windowWidth = typeof window !== "undefined" ? window.innerWidth : 1200;
      const windowHeight = typeof window !== "undefined" ? window.innerHeight : 800;

      // Center horizontally on target element, clamp within viewport
      const x = Math.min(Math.max(data.targetRect.left + data.targetRect.width / 2, 160), windowWidth - 170);

      // Determine top vs bottom placement based on available height
      let y = data.targetRect.bottom + 8;
      let placement: "bottom" | "top" = "bottom";

      if (y + 190 > windowHeight && data.targetRect.top > 200) {
        y = Math.max(10, data.targetRect.top - 8);
        placement = "top";
      }

      setPosition({ x, y, placement });
    }

    setActiveTooltip({
      ...data,
      visible: true,
    });
  };

  const hideTooltip = (immediate = false) => {
    if (immediate) {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      setActiveTooltip(null);
      return;
    }

    // Grace period so user can move mouse cursor into the tooltip card without it vanishing
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      setActiveTooltip(null);
    }, 280);
  };

  const cancelHide = () => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  };

  const openAiGuidance = (topic: { title: string; category?: string; iconId?: string; prompt?: string; directTabId?: string }) => {
    hideTooltip(true);
    if (aiGuidanceHandlerRef.current) {
      aiGuidanceHandlerRef.current(topic);
    }
  };

  const handleCopyCmd = (cmd: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(cmd);
    setCopiedCmd(cmd);
    setTimeout(() => setCopiedCmd(null), 2000);
  };

  const handleJumpToWorkspace = (tabId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    hideTooltip(true);
    if (navigateHandlerRef.current) {
      navigateHandlerRef.current(tabId);
    }
  };

  return (
    <TooltipContext.Provider
      value={{
        showTooltip,
        hideTooltip: () => hideTooltip(false),
        openAiGuidance,
        setNavigateHandler,
        setAiGuidanceHandler,
      }}
    >
      {children}

      {/* Global Interactive Informational Popup Card */}
      {activeTooltip?.visible && (
        <div
          onMouseEnter={cancelHide}
          onMouseLeave={() => hideTooltip(false)}
          className={`fixed z-[9999] transition-all duration-150 ease-out transform -translate-x-1/2 pointer-events-auto ${
            position.placement === "top" ? "-translate-y-full" : ""
          }`}
          style={{
            left: `${position.x}px`,
            top: `${position.y}px`,
          }}
        >
          <div className="bg-[#020502] border border-[#00ff66]/50 rounded-lg shadow-2xl p-3 w-80 max-w-[90vw] backdrop-blur-xl relative overflow-hidden font-mono text-xs select-none">
            {/* Top CRT Scanline & Accent */}
            <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#00ff66] to-transparent" />

            {/* Header: Title, Category Badge, Close */}
            <div className="flex items-center justify-between gap-2 mb-1.5 pb-1 border-b border-[#0d3815]">
              <div className="flex items-center gap-1.5 min-w-0">
                <Info className="w-3.5 h-3.5 text-[#00ff66] shrink-0" />
                <span className="text-xs font-bold tracking-wider uppercase text-[#ffffff] truncate">
                  {activeTooltip.title}
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {activeTooltip.category && (
                  <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-[#001507] text-[#39ff14] border border-[#0d3815] font-bold">
                    {activeTooltip.category}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => hideTooltip(true)}
                  className="text-[#4ade80]/60 hover:text-[#ffffff] p-0.5 rounded cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* Summarized Architecture Description */}
            <p className="text-[11px] font-mono text-[#4ade80]/80 leading-relaxed mb-2.5">
              {activeTooltip.description}
            </p>

            {/* Quick Shell Commands (if available) */}
            {activeTooltip.quickCommands && activeTooltip.quickCommands.length > 0 && (
              <div className="mb-2.5 bg-[#000000] border border-[#0d3815] rounded p-1.5 space-y-1">
                <span className="text-[9px] uppercase font-bold text-[#86efac] block">
                  Direct POSIX Verification:
                </span>
                {activeTooltip.quickCommands.slice(0, 2).map((cmd, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between text-[10px] text-[#00ff66] font-mono"
                  >
                    <code className="truncate max-w-[210px]">{cmd}</code>
                    <button
                      type="button"
                      onClick={(e) => handleCopyCmd(cmd, e)}
                      className="p-0.5 text-[#4ade80]/60 hover:text-[#ffffff] cursor-pointer"
                      title="Copy command"
                    >
                      {copiedCmd === cmd ? (
                        <Check className="w-2.5 h-2.5 text-[#39ff14]" />
                      ) : (
                        <Copy className="w-2.5 h-2.5" />
                      )}
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Action Bar: Direct Workspace Link + AI Guidance Chatbot */}
            <div className="flex items-center justify-between gap-1.5 pt-1.5 border-t border-[#0d3815]">
              {/* Direct Link to Workspace Module */}
              {activeTooltip.directTabId ? (
                <button
                  type="button"
                  onClick={(e) => handleJumpToWorkspace(activeTooltip.directTabId!, e)}
                  className="px-2 py-1 rounded bg-[#001507] hover:bg-[#002b0e] text-[#86efac] hover:text-[#ffffff] border border-[#0d3815] text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <span>Open View</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              ) : (
                <span className="text-[9px] text-[#4ade80]/50 font-mono">Runix Forge v2.4</span>
              )}

              {/* Direct Link to AI Chat Bot Guidance */}
              <button
                type="button"
                onClick={() =>
                  openAiGuidance({
                    title: activeTooltip.title,
                    category: activeTooltip.category,
                    iconId: activeTooltip.iconId,
                    prompt: activeTooltip.guidancePrompt,
                    directTabId: activeTooltip.directTabId,
                  })
                }
                className="px-2.5 py-1 rounded bg-[#00ff66] text-[#000000] hover:bg-[#39ff14] text-[10px] font-bold font-mono flex items-center gap-1 cursor-pointer transition-all shadow-sm shadow-[#00ff66]/20"
              >
                <Brain className="w-3 h-3" />
                <span>Ask AI Guidance</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </TooltipContext.Provider>
  );
}

export interface MatrixTooltipProps {
  title: string;
  description: string;
  category?: string;
  iconId?: string;
  directTabId?: string;
  quickCommands?: string[];
  guidancePrompt?: string;
  children: ReactNode;
  className?: string;
}

export function MatrixTooltip({
  title,
  description,
  category,
  iconId,
  directTabId,
  quickCommands,
  guidancePrompt,
  children,
  className = "",
}: MatrixTooltipProps) {
  const { showTooltip, hideTooltip } = useMatrixTooltip();
  const touchTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isTouchRef = useRef<boolean>(false);

  // Mouse Hover Handlers (External connected mouse / DeX Mode)
  const handleMouseEnter = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isTouchRef.current) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(hover: none)").matches
    ) {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    showTooltip({
      title,
      description,
      category,
      iconId,
      directTabId,
      quickCommands,
      guidancePrompt,
      targetRect: rect,
    });
  };

  const handleMouseLeave = () => {
    if (isTouchRef.current) return;
    hideTooltip();
  };

  // Touch Screen Long-Press Handlers (Samsung Galaxy Tab S9 bare-metal touch)
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    isTouchRef.current = true;
    const target = e.currentTarget;

    // Trigger on long press (420ms)
    touchTimerRef.current = setTimeout(() => {
      const rect = target.getBoundingClientRect();
      showTooltip({
        title,
        description,
        category,
        iconId,
        directTabId,
        quickCommands,
        guidancePrompt,
        targetRect: rect,
      });
      // Vibrate slightly if navigator.vibrate is supported on device
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        navigator.vibrate(25);
      }
    }, 420);
  };

  const handleTouchEnd = () => {
    if (touchTimerRef.current) {
      clearTimeout(touchTimerRef.current);
      touchTimerRef.current = null;
    }
    // Reset touch flag after small window
    setTimeout(() => {
      isTouchRef.current = false;
    }, 500);
  };

  const handleTouchMove = () => {
    // If finger moves significantly, cancel long press
    if (touchTimerRef.current) {
      clearTimeout(touchTimerRef.current);
      touchTimerRef.current = null;
    }
  };

  return (
    <div
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onTouchMove={handleTouchMove}
      onTouchCancel={handleTouchEnd}
      className={`inline-block ${className}`}
    >
      {children}
    </div>
  );
}
