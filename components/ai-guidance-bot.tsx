"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Image from "next/image";
import {
  Brain,
  Sparkles,
  Send,
  RotateCcw,
  ExternalLink,
  Copy,
  Check,
  Terminal,
  Cpu,
  Shield,
  ShieldAlert,
  Activity,
  X,
  MessageSquare,
  ChevronRight,
  BookOpen,
  BookmarkPlus,
} from "lucide-react";

export interface GuidanceMessage {
  id: string;
  sender: "user" | "ai" | "system";
  text: string;
  timestamp: string;
  relatedTabId?: string;
  commands?: string[];
  memoriesRecalled?: number;
  title?: string;
}

interface AIGuidanceBotProps {
  isOpen: boolean;
  onClose: () => void;
  initialTopic?: {
    iconId?: string;
    title: string;
    category?: string;
    prompt?: string;
    directTabId?: string;
  } | null;
  onNavigateToTab?: (tabId: string) => void;
}

export function AIGuidanceBot({
  isOpen,
  onClose,
  initialTopic,
  onNavigateToTab,
}: AIGuidanceBotProps) {
  const [messages, setMessages] = useState<GuidanceMessage[]>([
    {
      id: "msg-welcome",
      sender: "system",
      timestamp: "READY",
      text: "Runix Forge AI Guidance Bot online. Ask questions about any hardware module, thermal invariant, or cyber defense playbook.",
      commands: ["sv status", "taskset -p 0xf0 9142", "ip link set wg0 mtu 1420"],
    },
  ]);

  const [inputQuery, setInputQuery] = useState<string>("");
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);
  const [savedMemIds, setSavedMemIds] = useState<Record<string, boolean>>({});
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const lastTopicKeyRef = useRef<string | null>(null);

  const extractCommands = (text: string): string[] | undefined => {
    const commandMatches: string[] = [];
    const codeRegex = /```(?:bash|sh)?\n([\s\S]*?)```/g;
    let match;
    while ((match = codeRegex.exec(text)) !== null) {
      const lines = match[1].split("\n").filter((l) => l.trim() && !l.startsWith("#"));
      commandMatches.push(...lines.slice(0, 3));
    }
    return commandMatches.length > 0 ? commandMatches : undefined;
  };

  const fetchGuidance = useCallback(
    async (
      iconId: string,
      title: string,
      category: string,
      question: string,
      relatedTabId?: string
    ) => {
      setIsGenerating(true);
      const aiMsgId = `msg-ai-${Date.now()}`;
      const timestamp = new Date().toTimeString().split(" ")[0];

      try {
        const res = await fetch("/api/forge/guidance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            iconId,
            componentTitle: title,
            category,
            userQuestion: question,
            stream: true,
          }),
        });

        const contentType = res.headers.get("content-type") || "";
        if (contentType.includes("text/event-stream") && res.body) {
          setMessages((prev) => [
            ...prev,
            { id: aiMsgId, sender: "ai", timestamp, text: "", relatedTabId },
          ]);

          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          let accumulated = "";

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const frames = buffer.split("\n\n");
            buffer = frames.pop() || "";

            for (const frame of frames) {
              const line = frame.trim();
              if (!line.startsWith("data:")) continue;
              const payload = JSON.parse(line.slice(5).trim()) as {
                delta?: string;
                error?: string;
                done?: boolean;
                memoriesRecalled?: number;
              };
              if (payload.error) {
                throw new Error(payload.error);
              }
              if (payload.delta) {
                accumulated += payload.delta;
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === aiMsgId ? { ...m, text: accumulated } : m
                  )
                );
              }
              if (payload.done && typeof payload.memoriesRecalled === "number") {
                const count = payload.memoriesRecalled;
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === aiMsgId ? { ...m, memoriesRecalled: count } : m
                  )
                );
              }
            }
          }

          const finalText = accumulated || "No response received from guidance engine.";
          setMessages((prev) =>
            prev.map((m) =>
              m.id === aiMsgId
                ? { ...m, text: finalText, commands: extractCommands(finalText), title }
                : m
            )
          );
          return;
        }

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        const answer = data.answer || "No response received from guidance engine.";
        setMessages((prev) => [
          ...prev,
          {
            id: aiMsgId,
            sender: "ai",
            timestamp,
            text: answer,
            relatedTabId,
            commands: extractCommands(answer),
            memoriesRecalled:
              typeof data.memoriesRecalled === "number" ? data.memoriesRecalled : undefined,
            title,
          },
        ]);
      } catch (err: unknown) {
        const errMsg = err instanceof Error ? err.message : "Failed to obtain guidance";
        const errorMsg: GuidanceMessage = {
          id: `msg-err-${Date.now()}`,
          sender: "system",
          timestamp: new Date().toTimeString().split(" ")[0],
          text: `Guidance error: ${errMsg}`,
        };
        setMessages((prev) => [
          ...prev.filter((m) => m.id !== aiMsgId || m.text.length > 0),
          errorMsg,
        ]);
      } finally {
        setIsGenerating(false);
      }
    },
    []
  );

  // Auto-trigger when initialTopic is provided
  useEffect(() => {
    if (initialTopic && isOpen) {
      const topicKey = `${initialTopic.iconId}-${initialTopic.title}-${initialTopic.prompt || ""}`;
      if (lastTopicKeyRef.current !== topicKey) {
        lastTopicKeyRef.current = topicKey;
        const question =
          initialTopic.prompt ||
          `Provide summarized operational guidance, key architectural invariants, and top troubleshooting commands for ${initialTopic.title}.`;

        const timer = setTimeout(() => {
          const userMsg: GuidanceMessage = {
            id: `msg-user-${Date.now()}`,
            sender: "user",
            timestamp: new Date().toTimeString().split(" ")[0],
            text: `[Guidance Query: ${initialTopic.title}] ${question}`,
            relatedTabId: initialTopic.directTabId,
          };
          setMessages((prev) => [...prev, userMsg]);
          fetchGuidance(
            initialTopic.iconId || "general",
            initialTopic.title,
            initialTopic.category || "MODULE",
            question,
            initialTopic.directTabId
          );
        }, 10);

        return () => clearTimeout(timer);
      }
    }
  }, [initialTopic, isOpen, fetchGuidance]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isGenerating]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const query = inputQuery.trim();
    if (!query || isGenerating) return;

    const userMsg: GuidanceMessage = {
      id: `msg-user-${Date.now()}`,
      sender: "user",
      timestamp: new Date().toTimeString().split(" ")[0],
      text: query,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputQuery("");
    fetchGuidance("general_query", "Runix Forge Ecosystem", "QUERY", query);
  };

  const handleCopy = (cmd: string) => {
    navigator.clipboard.writeText(cmd);
    setCopiedCmd(cmd);
    setTimeout(() => setCopiedCmd(null), 2000);
  };

  const handleSaveToMemory = async (msg: GuidanceMessage) => {
    if (!msg.text.trim() || savedMemIds[msg.id]) return;
    try {
      const res = await fetch("/api/ai/memory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: "troubleshooting",
          title: msg.title ? `Guidance: ${msg.title}` : "AI Guidance Note",
          content: msg.text.slice(0, 3500),
          tags: ["guidance", msg.relatedTabId || "general"],
          source: "guidance_bot",
        }),
      });
      if (res.ok) {
        setSavedMemIds((prev) => ({ ...prev, [msg.id]: true }));
      }
    } catch {
      // Ignore transient network errors on optional save button
    }
  };

  if (!isOpen) return null;

  return (
    <div
      id="ai-guidance-bot-modal"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#000000]/80 backdrop-blur-sm p-0 sm:p-3 font-mono text-xs"
    >
      <div className="bg-[#020502] border border-[#0d3815] rounded-t-2xl sm:rounded-lg max-w-2xl w-full h-[88dvh] sm:h-[620px] sm:max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-scaleUp pb-safe">
        <div className="min-h-[48px] bg-[#040e06] border-b border-[#0d3815] px-4 flex items-center justify-between shrink-0 select-none">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative w-7 h-7 rounded-full overflow-hidden border border-[#c084fc]/70 shadow-[0_0_8px_rgba(192,132,252,0.5)] shrink-0 bg-[#000000]">
              <Image
                src="/brand-sigil.webp"
                alt="Runix Forge Sigil"
                fill
                sizes="28px"
                className="object-cover"
              />
            </div>
            <span className="text-xs font-bold text-[#ffffff] uppercase tracking-wider truncate font-mono">
              AI Guidance Bot
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[10px] px-2 py-0.5 rounded bg-[#002b0e] text-[#39ff14] border border-[#00ff66]/40 font-bold hidden sm:inline">
              STREAM READY
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI Guidance Bot"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center -mr-2 text-[#4ade80]/70 hover:text-[#ffffff] rounded hover:bg-[#001507] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Suggested Quick Question Chips */}
        <div className="bg-[#001507] border-b border-[#0d3815] px-3 py-2 flex items-center gap-1.5 overflow-x-auto shrink-0 text-[10px]">
          <span className="text-[#4ade80]/60 shrink-0">Quick Topics:</span>
          <button
            type="button"
            onClick={() =>
              fetchGuidance("thermal", "System Telemetry", "HARDWARE", "Explain Snapdragon 8 Gen 2 Knox thermal limits and big.LITTLE core pinning.")
            }
            className="px-2 py-0.5 rounded bg-[#020502] hover:bg-[#002b0e] text-[#86efac] border border-[#0d3815] shrink-0 cursor-pointer"
          >
            Knox Thermal Ceilings
          </button>
          <button
            type="button"
            onClick={() =>
              fetchGuidance("mesh", "Encrypted Mesh", "NETWORK", "How to remediate mobile carrier CGNAT MTU packet fragmentation in WireGuard?")
            }
            className="px-2 py-0.5 rounded bg-[#020502] hover:bg-[#002b0e] text-[#86efac] border border-[#0d3815] shrink-0 cursor-pointer"
          >
            CGNAT MTU Remediation
          </button>
          <button
            type="button"
            onClick={() =>
              fetchGuidance("auditor", "Vulnerability Auditor", "SECURITY", "How does Ed25519 digital asset signing enforce zero-trust binary execution?")
            }
            className="px-2 py-0.5 rounded bg-[#020502] hover:bg-[#002b0e] text-[#86efac] border border-[#0d3815] shrink-0 cursor-pointer"
          >
            Ed25519 Asset Guard
          </button>
          <button
            type="button"
            onClick={() =>
              fetchGuidance("wal", "SQLite WAL", "STORAGE", "Explain SQLite WAL 256MB MMAP and PRAGMA wal_checkpoint(TRUNCATE).")
            }
            className="px-2 py-0.5 rounded bg-[#020502] hover:bg-[#002b0e] text-[#86efac] border border-[#0d3815] shrink-0 cursor-pointer"
          >
            SQLite WAL & MMAP
          </button>
        </div>

        {/* Message Thread Stream */}
        <div className="flex-1 p-4 bg-[#000000] overflow-y-auto space-y-3 font-mono">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col space-y-1 ${
                msg.sender === "user"
                  ? "items-end"
                  : "items-start"
              }`}
            >
              <div className="flex items-center gap-1.5 text-[10px] text-[#4ade80]/50 px-1">
                <span>
                  {msg.sender === "user" ? "Operator" : msg.sender === "ai" ? "Runix AI Guidance" : "System Daemon"}
                </span>
                <span>•</span>
                <span>{msg.timestamp}</span>
                {typeof msg.memoriesRecalled === "number" && msg.memoriesRecalled > 0 && (
                  <>
                    <span>•</span>
                    <span className="text-[#00ff66]">
                      Recalled {msg.memoriesRecalled} {msg.memoriesRecalled === 1 ? "memory" : "memories"}
                    </span>
                  </>
                )}
              </div>

              <div
                className={`p-3 rounded-lg max-w-[90%] text-xs leading-relaxed whitespace-pre-wrap ${
                  msg.sender === "user"
                    ? "bg-[#002b0e] border border-[#00ff66]/40 text-[#ffffff]"
                    : msg.sender === "ai"
                    ? "bg-[#020502] border border-[#0d3815] text-[#d1fae5]"
                    : "bg-[#040e06] border border-[#0d3815] text-[#86efac]"
                }`}
              >
                {msg.text}

                {msg.sender === "ai" && msg.text.length > 20 && (
                  <div className="mt-2 pt-2 border-t border-[#0d3815]/60 flex justify-end">
                    <button
                      type="button"
                      onClick={() => void handleSaveToMemory(msg)}
                      disabled={Boolean(savedMemIds[msg.id])}
                      className="px-2 py-0.5 rounded bg-[#001507] hover:bg-[#002b0e] border border-[#0d3815] text-[10px] text-[#86efac] flex items-center gap-1 cursor-pointer disabled:opacity-60"
                    >
                      {savedMemIds[msg.id] ? (
                        <>
                          <Check className="w-3 h-3 text-[#39ff14]" />
                          <span>Saved to Memory</span>
                        </>
                      ) : (
                        <>
                          <BookmarkPlus className="w-3 h-3 text-[#00ff66]" />
                          <span>Save to Memory</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {/* Direct Action Jump Button */}
                {msg.relatedTabId && onNavigateToTab && (
                  <div className="mt-2.5 pt-2 border-t border-[#0d3815] flex items-center justify-between">
                    <span className="text-[10px] text-[#4ade80]/70">
                      Module Workspace Ready:
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onNavigateToTab(msg.relatedTabId!);
                        onClose();
                      }}
                      className="px-2 py-0.5 rounded bg-[#00ff66] text-[#000000] hover:bg-[#39ff14] text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <span>Open {msg.relatedTabId} Tab</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                )}

                {/* Suggested Executable Commands */}
                {msg.commands && msg.commands.length > 0 && (
                  <div className="mt-2.5 pt-2 border-t border-[#0d3815]/70 space-y-1">
                    <span className="text-[10px] uppercase font-bold text-[#86efac] block">
                      Direct Verification Commands:
                    </span>
                    <div className="space-y-1">
                      {msg.commands.map((cmd, idx) => (
                        <div
                          key={idx}
                          className="bg-[#000000] border border-[#0d3815] rounded p-1.5 flex items-center justify-between text-[11px] font-mono group"
                        >
                          <code className="text-[#00ff66] truncate">{cmd}</code>
                          <button
                            type="button"
                            onClick={() => handleCopy(cmd)}
                            className="p-1 text-[#4ade80]/60 hover:text-[#00ff66] cursor-pointer shrink-0 ml-2"
                            title="Copy command"
                          >
                            {copiedCmd === cmd ? (
                              <Check className="w-3 h-3 text-[#39ff14]" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}

          {isGenerating && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-[#020502] border border-[#0d3815] text-xs text-[#86efac] max-w-xs animate-pulse">
              <Sparkles className="w-4 h-4 text-[#00ff66] animate-spin" />
              <span>Analyzing silicon boundaries &amp; invariants...</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Bar */}
        <form
          onSubmit={handleSubmit}
          className="p-2.5 bg-[#040e06] border-t border-[#0d3815] flex items-center gap-2 shrink-0"
        >
          <input
            type="text"
            value={inputQuery}
            onChange={(e) => setInputQuery(e.target.value)}
            placeholder="Ask AI Guidance (e.g. CPU pinning on Tab S9?)..."
            className="flex-1 min-h-[44px] bg-[#000000] border border-[#0d3815] focus:border-[#00ff66] rounded px-3 text-xs text-[#ffffff] font-mono outline-none placeholder-[#4ade80]/40"
          />
          <button
            type="submit"
            disabled={!inputQuery.trim() || isGenerating}
            className="min-h-[44px] min-w-[44px] px-3 rounded bg-[#00ff66] text-[#000000] hover:bg-[#39ff14] text-xs font-bold font-mono flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 transition-all shadow-sm shadow-[#00ff66]/20"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Ask AI</span>
          </button>
        </form>
      </div>
    </div>
  );
}
