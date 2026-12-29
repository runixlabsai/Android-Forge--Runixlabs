"use client";

import React, { useState, useEffect } from "react";
import {
  Terminal,
  Cpu,
  Brain,
  BrainCircuit,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Layers,
  Copy,
  Check,
  Download,
  FileCode,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Server,
  Smartphone,
  Sparkles,
  Code2,
  RefreshCw,
  BookOpen,
  Database,
  Lock,
  ArrowLeftRight,
  Package,
  FolderGit2,
  GitCompare,
  Zap,
  Split,
  ArrowDownUp,
  Activity,
  Star,
  PanelRight,
  ListTodo,
  Radio,
  FileText,
  Sliders,
  ChevronRight,
  ExternalLink,
  LayoutGrid,
  Workflow,
  Menu,
  X,
} from "lucide-react";
import {
  CANONICAL_SCAFFOLDS,
  ScaffoldTemplate,
  validateScriptRules,
  ValidationRuleResult,
  transpileSystemdToRunit,
  transpileRunitToSystemd,
  remediateScriptIdempotency,
  generateGreyMatrixStager,
  TranspilerResult,
  RemediationResult,
} from "@/lib/forge-data";
import dynamic from "next/dynamic";
import { TooltipProvider, MatrixTooltip, useMatrixTooltip } from "./matrix-tooltip";
import { MetricsSidebar } from "./metrics-sidebar";
import { TerminalEmulator } from "./terminal-emulator";
import Image from "next/image";
import { AIGuidanceBot } from "./ai-guidance-bot";
import { AndroidAutomationHub } from "./android-automation-hub";
import { PWAInstallButton, OfflineIndicator, ServiceWorkerRegister } from "./pwa-controls";
import { FirebaseProvider } from "./firebase-provider";
import { CloudSyncHeaderButton, CloudSyncModal } from "./cloud-sync-panel";

function ModuleLoadingFallback() {
  return (
    <div className="max-w-7xl mx-auto p-6 bg-[#020502] border border-[#0d3815] rounded-lg flex items-center gap-3 text-xs font-mono text-[#86efac]">
      <RefreshCw className="w-4 h-4 text-[#00ff66] animate-spin shrink-0" />
      <span>Loading module...</span>
    </div>
  );
}

const IntelligenceGuide = dynamic(
  () => import("./intelligence-guide").then((m) => m.IntelligenceGuide),
  { loading: ModuleLoadingFallback }
);
const PlanView = dynamic(() => import("./plan-view").then((m) => m.PlanView), {
  loading: ModuleLoadingFallback,
});
const EnhancementsSuite = dynamic(
  () => import("./enhancements-suite").then((m) => m.EnhancementsSuite),
  { loading: ModuleLoadingFallback }
);
const ProjectBuilder = dynamic(
  () => import("./project-builder").then((m) => m.ProjectBuilder),
  { loading: ModuleLoadingFallback }
);
const AutonomousGovernanceSuite = dynamic(
  () => import("./autonomous-governance").then((m) => m.AutonomousGovernanceSuite),
  { loading: ModuleLoadingFallback }
);
const AiIntelligenceSuite = dynamic(
  () => import("./ai-intelligence-suite").then((m) => m.AiIntelligenceSuite),
  { loading: ModuleLoadingFallback }
);
const SystemTelemetry = dynamic(
  () => import("./system-telemetry").then((m) => m.SystemTelemetry),
  { loading: ModuleLoadingFallback }
);
const PrivateMeshServer = dynamic(
  () => import("./private-mesh-server").then((m) => m.PrivateMeshServer),
  { loading: ModuleLoadingFallback }
);
const AIPlaybooksSelfHealing = dynamic(
  () => import("./ai-playbooks-healing").then((m) => m.AIPlaybooksSelfHealing),
  { loading: ModuleLoadingFallback }
);
const AIVulnerabilityAuditor = dynamic(
  () => import("./ai-vulnerability-auditor").then((m) => m.AIVulnerabilityAuditor),
  { loading: ModuleLoadingFallback }
);
const ModularWidgetHud = dynamic(
  () => import("./modular-widget-hud").then((m) => m.ModularWidgetHud),
  { loading: ModuleLoadingFallback }
);
const ReleasePackageModal = dynamic(
  () => import("./release-package-modal").then((m) => m.ReleasePackageModal),
  { ssr: false }
);
const TranspilerTab = dynamic(
  () => import("./console-tabs/transpiler-tab").then((m) => m.TranspilerTab),
  { loading: ModuleLoadingFallback }
);
const RemediatorTab = dynamic(
  () => import("./console-tabs/remediator-tab").then((m) => m.RemediatorTab),
  { loading: ModuleLoadingFallback }
);
const StagerTab = dynamic(
  () => import("./console-tabs/stager-tab").then((m) => m.StagerTab),
  { loading: ModuleLoadingFallback }
);
const ValidatorTab = dynamic(
  () => import("./console-tabs/validator-tab").then((m) => m.ValidatorTab),
  { loading: ModuleLoadingFallback }
);

export function ForgeConsole() {
  return (
    <FirebaseProvider>
      <TooltipProvider>
        <ForgeConsoleInner />
      </TooltipProvider>
    </FirebaseProvider>
  );
}

function ForgeConsoleInner() {
  const { setNavigateHandler, setAiGuidanceHandler } = useMatrixTooltip();
  const [showReleaseModal, setShowReleaseModal] = useState<boolean>(false);
  const [showCloudSyncModal, setShowCloudSyncModal] = useState<boolean>(false);
  const [isAiBotOpen, setIsAiBotOpen] = useState<boolean>(false);
  const [aiBotTopic, setAiBotTopic] = useState<{
    iconId?: string;
    title: string;
    category?: string;
    prompt?: string;
    directTabId?: string;
  } | null>(null);

  type TabType =
    | "terminal"
    | "automation"
    | "hud"
    | "playbooks"
    | "auditor"
    | "telemetry"
    | "mesh_server"
    | "autonomous"
    | "ai_core"
    | "synthesizer"
    | "project_builder"
    | "canonical"
    | "enhancements"
    | "transpiler"
    | "remediator"
    | "stager"
    | "validator"
    | "intelligence"
    | "plan"
    | "profile";

  const [activeTab, setActiveTab] = useState<TabType>("terminal");
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState<boolean>(false);
  const [initialAutomationAction, setInitialAutomationAction] = useState<string | undefined>(undefined);
  const [showPersistentHud, setShowPersistentHud] = useState<boolean>(false);
  const [showMetricsSidebar, setShowMetricsSidebar] = useState<boolean>(false);
  const [favoriteScaffolds, setFavoriteScaffolds] = useState<string[]>([
    "termux-runit-daemon",
    "llama-edge-daemon",
  ]);

  // Synthesizer State
  const [prompt, setPrompt] = useState(
    "Write a bare-metal Termux runit worker daemon on ARM64 Samsung Galaxy Tab S9 that initializes an SQLite database with WAL and 256MB memory-mapped I/O, acquires termux-wake-lock, traps SIGTERM/SIGINT to release locks, and processes an idempotent task queue."
  );
  const [targetPlatform, setTargetPlatform] = useState<string>("termux_arm64");
  const [moduleType, setModuleType] = useState<string>("bash_daemon");
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedCode, setGeneratedCode] = useState<string>("");
  const [generationMeta, setGenerationMeta] = useState<{ model: string; note?: string } | null>(null);
  const [synthesizerError, setSynthesizerError] = useState<string | null>(null);

  // Canonical Library State
  const [selectedScaffold, setSelectedScaffold] = useState<ScaffoldTemplate>(CANONICAL_SCAFFOLDS[0]);
  const [scaffoldFilter, setScaffoldFilter] = useState<string>("all");

  // Transpiler State
  const [transpilerDirection, setTranspilerDirection] = useState<"systemd_to_runit" | "runit_to_systemd">("systemd_to_runit");
  const [transpilerDaemonName, setTranspilerDaemonName] = useState<string>("yggdrasil-worker");
  const [transpilerInput, setTranspilerInput] = useState<string>(CANONICAL_SCAFFOLDS[3].code);
  const [transpilerActiveScript, setTranspilerActiveScript] = useState<"primary" | "companion">("primary");
  const [transpileResult, setTranspileResult] = useState<TranspilerResult | null>(() =>
    transpileSystemdToRunit(CANONICAL_SCAFFOLDS[3].code, "yggdrasil-worker")
  );

  // Remediator State
  const initialUnsafeSample = `#!/bin/bash
# Sample script with unverified appends, hardcoded FHS paths & missing safety traps
echo "Configuring environment..."
echo "export PATH=/usr/bin:$PATH" >> ~/.bashrc
mkdir /tmp/yggdrasil_run
echo "worker_active" > /tmp/yggdrasil_run/status.txt

# TODO: Add signal handlers and proper wake-locks
echo "Done."`;

  const [remediatorInput, setRemediatorInput] = useState<string>(initialUnsafeSample);
  const [remediationResult, setRemediationResult] = useState<RemediationResult | null>(() =>
    remediateScriptIdempotency(initialUnsafeSample, "worker.sh")
  );
  const [diffMode, setDiffMode] = useState<"split" | "unified">("split");
  const [patchAppliedMessage, setPatchAppliedMessage] = useState<string | null>(null);

  // Stager State
  const [stagerTaskId, setStagerTaskId] = useState<string>("FORGE_TASK_9824");
  const [stagerTargetPath, setStagerTargetPath] = useState<string>("$HOME/.yggdrasil/bin/yggdrasil_worker.sh");
  const [stagerPayload, setStagerPayload] = useState<string>(CANONICAL_SCAFFOLDS[0].code);
  const [stagerScript, setStagerScript] = useState<string>(() =>
    generateGreyMatrixStager(CANONICAL_SCAFFOLDS[0].code, "$HOME/.yggdrasil/bin/yggdrasil_worker.sh", "FORGE_TASK_9824")
  );

  // Validator State
  const [validatorInput, setValidatorInput] = useState<string>(CANONICAL_SCAFFOLDS[0].code);
  const [validationResults, setValidationResults] = useState<ValidationRuleResult[]>(() =>
    validateScriptRules(CANONICAL_SCAFFOLDS[0].code, CANONICAL_SCAFFOLDS[0].filename)
  );

  // Copy Feedback
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const prefetch = () => {
      void import("./android-automation-hub");
      void import("./system-telemetry");
      void import("./private-mesh-server");
      void import("./ai-intelligence-suite");
    };
    if (typeof win.requestIdleCallback === "function") {
      const id = win.requestIdleCallback(prefetch, { timeout: 2500 });
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = setTimeout(prefetch, 1200);
    return () => clearTimeout(timer);
  }, []);

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleDownload = (content: string, filename: string) => {
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const toggleFavorite = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setFavoriteScaffolds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSynthesize = async () => {
    if (!prompt.trim() || isGenerating) return;
    setIsGenerating(true);
    setSynthesizerError(null);
    setGeneratedCode("");
    setGenerationMeta(null);

    try {
      const res = await fetch("/api/forge/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          targetPlatform,
          moduleType,
          stream: true,
        }),
      });

      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("text/event-stream") && res.body) {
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
              done?: boolean;
              modelUsed?: string;
              note?: string;
              error?: string;
            };
            if (payload.error) {
              throw new Error(payload.error);
            }
            if (payload.delta) {
              accumulated += payload.delta;
              setGeneratedCode(accumulated);
            }
            if (payload.done) {
              setGenerationMeta({
                model: payload.modelUsed || "gemini-helium",
                note: payload.note,
              });
            }
          }
        }
        return;
      }

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || `HTTP error ${res.status}`);
      }

      setGeneratedCode(data.code || "");
      setGenerationMeta({
        model: data.modelUsed || "gemini-helium",
        note: data.note,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to synthesize code";
      setSynthesizerError(msg);
    } finally {
      setIsGenerating(false);
    }
  };

  const runValidation = (codeToTest: string) => {
    const results = validateScriptRules(codeToTest, "inspected_code.sh");
    setValidationResults(results);
  };

  const handleSendToValidator = (code: string) => {
    setValidatorInput(code);
    runValidation(code);
    setActiveTab("validator");
  };

  const handleSendToTranspiler = (code: string) => {
    setTranspilerInput(code);
    if (code.includes("[Unit]") || code.includes("ExecStart=")) {
      setTranspilerDirection("systemd_to_runit");
      setTranspileResult(transpileSystemdToRunit(code, transpilerDaemonName));
    } else {
      setTranspilerDirection("runit_to_systemd");
      setTranspileResult(transpileRunitToSystemd(code, transpilerDaemonName));
    }
    setActiveTab("transpiler");
  };

  const handleSendToRemediator = (code: string) => {
    setRemediatorInput(code);
    const res = remediateScriptIdempotency(code, "script.sh");
    setRemediationResult(res);
    setActiveTab("remediator");
  };

  const handleSendToStager = (code: string, destPath?: string) => {
    setStagerPayload(code);
    const dest = destPath || "$HOME/.yggdrasil/bin/worker.sh";
    setStagerTargetPath(dest);
    const script = generateGreyMatrixStager(code, dest, stagerTaskId);
    setStagerScript(script);
    setActiveTab("stager");
  };

  const handleExecuteTranspile = () => {
    if (transpilerDirection === "systemd_to_runit") {
      setTranspileResult(transpileSystemdToRunit(transpilerInput, transpilerDaemonName || "yggdrasil-worker"));
    } else {
      setTranspileResult(transpileRunitToSystemd(transpilerInput, transpilerDaemonName || "yggdrasil-worker"));
    }
  };

  const handleDeployAllPatches = () => {
    if (remediationResult) {
      setRemediatorInput(remediationResult.remediatedCode);
      setPatchAppliedMessage("All AST idempotency patches deployed into active workspace buffer. f(f(x))=f(x) guaranteed.");
      setTimeout(() => setPatchAppliedMessage(null), 4000);
    }
  };

  const handleQuickHeal = () => {
    const healed = remediateScriptIdempotency(remediatorInput, "quick_heal.sh");
    setRemediationResult(healed);
    setRemediatorInput(healed.remediatedCode);
    setPatchAppliedMessage("Quick Heal executed: signal traps injected, unsafe >> appends eliminated, existence gates secured.");
    setTimeout(() => setPatchAppliedMessage(null), 4000);
  };

  const filteredScaffolds = CANONICAL_SCAFFOLDS.filter((item) => {
    if (scaffoldFilter === "favorites") return favoriteScaffolds.includes(item.id);
    if (scaffoldFilter === "rust") return item.category === "Rust CLI Utility" || item.language === "rust";
    if (scaffoldFilter === "termux") return item.target.includes("Termux");
    if (scaffoldFilter === "ubuntu") return item.target.includes("Ubuntu");
    if (scaffoldFilter === "edge_ai") return item.category === "Edge AI Daemon";
    if (scaffoldFilter === "boot") return item.category === "Termux:Boot Orchestrator";
    if (scaffoldFilter === "stager") return item.category === "Quarantine Stager";
    if (scaffoldFilter === "ipc") return item.category === "SQLite WAL Persistence" || item.category === "C11 IPC Socket";
    return true;
  });

  const passedCount = validationResults.filter((r) => r.passed).length;
  const criticalFails = validationResults.filter((r) => !r.passed && r.severity === "critical").length;

  useEffect(() => {
    setNavigateHandler((tabId: string) => setActiveTab(tabId as TabType));
    setAiGuidanceHandler((topic) => {
      setAiBotTopic(topic);
      setIsAiBotOpen(true);
    });
  }, [setNavigateHandler, setAiGuidanceHandler]);

  // Support Android App Shortcuts, Tasker deep-links, and ADB VIEW intents (?tab=...&action=...)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const requestedTab = params.get("tab") as TabType | null;
    const requestedAction = params.get("action");
    const validTabs: TabType[] = [
      "terminal",
      "automation",
      "hud",
      "playbooks",
      "auditor",
      "telemetry",
      "mesh_server",
      "autonomous",
      "ai_core",
      "synthesizer",
      "project_builder",
      "canonical",
      "enhancements",
      "transpiler",
      "remediator",
      "stager",
      "validator",
      "intelligence",
      "plan",
      "profile",
    ];
    if (requestedTab && validTabs.includes(requestedTab)) {
      queueMicrotask(() => setActiveTab(requestedTab));
    }
    if (requestedAction) {
      queueMicrotask(() => setInitialAutomationAction(requestedAction));
    }

    const sharedTitle = params.get("shared_title") || "";
    const sharedText = params.get("shared_text") || "";
    const sharedUrl = params.get("shared_url") || "";
    const combinedShare = [sharedTitle, sharedText, sharedUrl].filter(Boolean).join("\n").trim();
    if (combinedShare) {
      queueMicrotask(() => {
        setValidatorInput(combinedShare);
        setValidationResults(validateScriptRules(combinedShare, "shared_android_snippet.sh"));
        setActiveTab("validator");
      });
    }
  }, []);

  const mobileDrawerItems: Array<{ id: TabType; label: string; category: string }> = [
    { id: "terminal", label: "Terminal", category: "Shell" },
    { id: "automation", label: "Android Auto", category: "Bridge" },
    { id: "synthesizer", label: "Synthesizer", category: "CodeGen" },
    { id: "validator", label: "Linter", category: "Checks" },
    { id: "telemetry", label: "Telemetry", category: "Sensors" },
    { id: "hud", label: "3-Slot HUD", category: "Widgets" },
    { id: "mesh_server", label: "Mesh VPN", category: "Network" },
    { id: "autonomous", label: "AI Governor", category: "Hardware" },
    { id: "ai_core", label: "AI Core", category: "Intelligence" },
    { id: "playbooks", label: "Playbooks", category: "Healing" },
    { id: "auditor", label: "CVE Auditor", category: "Security" },
    { id: "project_builder", label: "Builder", category: "Scaffolds" },
    { id: "canonical", label: "Vault", category: "Templates" },
    { id: "enhancements", label: "Perf Suite", category: "Tuning" },
    { id: "transpiler", label: "Transpiler", category: "Init" },
    { id: "remediator", label: "Remediator", category: "AST" },
    { id: "stager", label: "Stager", category: "Quarantine" },
    { id: "plan", label: "Plan DAG", category: "Topology" },
    { id: "intelligence", label: "Guide Vault", category: "Docs" },
    { id: "profile", label: "Profile", category: "Spec" },
  ];

  return (
    <div
      id="forge-obsidian-root"
      className="h-dvh w-full bg-[#000000] text-[#d1fae5] font-mono flex flex-col overflow-hidden selection:bg-[#00ff66]/20 selection:text-[#00ff66]"
    >
        {/* Top Header Strip - Onyx Carbon Background (#020502) with 1px Matrix Border (#0d3815) */}
        <header
          id="forge-header"
          className="min-h-[48px] md:h-11 pt-safe border-b border-[#0d3815] bg-[#020502] flex items-center justify-between px-3 gap-2 shrink-0 z-40"
        >
          {/* Brand & Breadcrumbs */}
          <div className="flex items-center gap-3">
            <MatrixTooltip
              title="Runix Forge & Arcane Sigil"
              description="Click to open Release Center, download .tar.gz / .zip packages, and view scored capability evaluations."
              category="BRAND IDENTITY"
            >
              <div
                onClick={() => setShowReleaseModal(true)}
                className="flex items-center gap-2 cursor-pointer group"
              >
                <div className="relative w-7 h-7 rounded-full overflow-hidden border border-[#c084fc]/70 group-hover:border-[#c084fc] shadow-[0_0_10px_rgba(192,132,252,0.4)] group-hover:shadow-[0_0_15px_rgba(192,132,252,0.7)] shrink-0 transition-all bg-[#000000]">
                  <Image
                    src="/brand-sigil.webp"
                    alt="Runix Forge Sigil"
                    fill
                    sizes="28px"
                    className="object-cover"
                    priority
                  />
                </div>
                <div className="flex flex-col">
                  <span className="font-bold text-xs tracking-wider uppercase text-[#ffffff] group-hover:text-[#c084fc] transition-colors">
                    Runix Forge
                  </span>
                  <span className="text-[9px] text-[#4ade80]/60 font-mono -mt-0.5">v2.4.0 &bull; Release</span>
                </div>
              </div>
            </MatrixTooltip>

            <span className="hidden sm:inline text-[#0d3815]">/</span>

            {/* Obsidian-Style Breadcrumb Navigation */}
            <div className="hidden sm:flex items-center gap-1 text-[11px] text-[#4ade80]/70">
              <span className="text-[#4ade80]/50">workspace</span>
              <span>/</span>
              <span className="text-[#86efac] font-medium capitalize">{activeTab}</span>
              {activeTab === "canonical" && (
                <>
                  <span>/</span>
                  <span className="text-[#ffffff] truncate max-w-[140px]">{selectedScaffold.filename}</span>
                </>
              )}
            </div>
          </div>

          {/* Node Architecture Indicators & Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 text-xs shrink-0">
            <PWAInstallButton compact />

            <MatrixTooltip
              title="Samsung Galaxy Tab S9"
              description="Snapdragon 8 Gen 2, ARM64 bare-metal Termux runtime. Zero PRoot overhead."
              category="RECOVERY NODE"
            >
              <div className="hidden lg:flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#040e06] border border-[#0d3815] text-[11px]">
                <Smartphone className="w-3 h-3 text-[#00ff66]" />
                <span className="text-[#4ade80]/70">Tab S9:</span>
                <span className="text-[#ffffff] font-medium">ARM64</span>
              </div>
            </MatrixTooltip>

            <MatrixTooltip
              title="HP 470 G9 Master Host"
              description="Ubuntu 24.04 LTS x86_64 running Systemd user daemons & loopback bridge."
              category="MASTER NODE"
            >
              <div className="hidden xl:flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#040e06] border border-[#0d3815] text-[11px]">
                <Server className="w-3 h-3 text-[#86efac]" />
                <span className="text-[#4ade80]/70">Master:</span>
                <span className="text-[#ffffff] font-medium">Ubuntu</span>
              </div>
            </MatrixTooltip>

            <button
              type="button"
              onClick={() => setActiveTab("automation")}
              className={`hidden sm:flex min-h-[34px] px-2.5 py-1 rounded border text-xs font-mono items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === "automation"
                  ? "bg-[#002b0e] text-[#00ff66] border-[#00ff66]/50"
                  : "bg-[#040e06] text-[#86efac] hover:text-[#ffffff] border-[#0d3815]"
              }`}
            >
              <Workflow className="w-3.5 h-3.5 text-[#00ff66]" />
              <span>Automate</span>
            </button>

            <MatrixTooltip
              title="3-Module Widget HUD"
              description="Collapsible & persistent moveable HUD supporting up to 3 coexisting plug-and-play modules with 6 presets."
              category="WIDGET HUD"
              directTabId="hud"
              quickCommands={["hud", "f-invariant"]}
              guidancePrompt="How does the 3-module HUD coordinate plug-and-play presets and persistent views?"
            >
              <button
                type="button"
                onClick={() => setShowPersistentHud(!showPersistentHud)}
                className={`hidden md:flex px-2.5 py-1 rounded border text-xs font-mono items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  showPersistentHud
                    ? "bg-[#002b0e] text-[#00ff66] border-[#00ff66]/50 shadow-sm shadow-[#00ff66]/20"
                    : "bg-[#040e06] text-[#4ade80]/70 hover:text-[#ffffff] border-[#0d3815]"
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5 text-[#00ff66]" />
                <span>HUD [3-Slot]</span>
              </button>
            </MatrixTooltip>

            <MatrixTooltip
              title="Runix AI Guidance Bot"
              description="Contextual technical oracle, troubleshooting assistance, and bare-metal POSIX guidance for all modules."
              category="AI GUIDANCE"
              guidancePrompt="Provide full operational overview of Runix Forge and available diagnostic tools."
            >
              <button
                type="button"
                onClick={() => {
                  setAiBotTopic({
                    title: "Runix Forge System Overview",
                    category: "CORE",
                    prompt: "Provide an architectural overview of Runix Forge, its invariant rules, and key diagnostic commands.",
                  });
                  setIsAiBotOpen(true);
                }}
                aria-label="Open AI Guidance"
                className={`min-h-[38px] min-w-[38px] md:min-h-0 md:min-w-0 px-2 md:px-2.5 py-1 rounded border text-xs font-mono flex items-center justify-center gap-1.5 transition-all cursor-pointer shrink-0 ${
                  isAiBotOpen
                    ? "bg-[#002b0e] text-[#00ff66] border-[#00ff66]/50"
                    : "bg-[#040e06] text-[#4ade80]/80 hover:text-[#ffffff] border-[#0d3815]"
                }`}
              >
                <Brain className="w-4 h-4 md:w-3.5 md:h-3.5 text-[#00ff66]" />
                <span className="hidden lg:inline">AI Guidance</span>
              </button>
            </MatrixTooltip>

            {/* Multi-Device Cloud Sync Button */}
            <CloudSyncHeaderButton onClick={() => setShowCloudSyncModal(true)} />

            {/* Release Packaging & Scored Evaluation Button */}
            <MatrixTooltip
              title="Release Center & Capability Evaluation"
              description="Download distribution packages (.tar.gz and .zip), inspect SHA256 hashes, and review capability scoring (99.7%)."
              category="RELEASE"
            >
              <button
                type="button"
                onClick={() => setShowReleaseModal(true)}
                className="hidden md:flex px-2.5 py-1 rounded border border-[#c084fc]/50 bg-[#2b0040]/70 hover:bg-[#3b0764] text-[#e9d5ff] hover:text-[#ffffff] text-xs font-mono items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                <Package className="w-3.5 h-3.5 text-[#c084fc]" />
                <span className="font-bold">Release v2.4.0</span>
              </button>
            </MatrixTooltip>

            <MatrixTooltip
              title="Telemetry Sidebar"
              description="Hardware telemetry, battery governor, and SQLite memory-mapped buffer monitor."
              category="TELEMETRY"
            >
              <button
                type="button"
                onClick={() => setShowMetricsSidebar(!showMetricsSidebar)}
                aria-label="Toggle telemetry sidebar"
                className={`min-h-[38px] min-w-[38px] md:min-h-0 md:min-w-0 px-2 md:px-2.5 py-1 rounded border text-xs font-mono flex items-center justify-center gap-1.5 transition-all cursor-pointer shrink-0 ${
                  showMetricsSidebar
                    ? "bg-[#002b0e] text-[#00ff66] border-[#00ff66]/50"
                    : "bg-[#040e06] text-[#4ade80]/80 hover:text-[#ffffff] border-[#0d3815]"
                }`}
              >
                <Activity className="w-4 h-4 md:w-3.5 md:h-3.5 text-[#00ff66]" />
                <span className="hidden lg:inline">Telemetry</span>
                <PanelRight className="hidden md:block w-3.5 h-3.5" />
              </button>
            </MatrixTooltip>
          </div>
        </header>

        {/* Main Obsidian Workspace Layout (Ribbon + Content + Collapsible Telemetry) */}
        <div className="flex-1 flex overflow-hidden relative">
          {/* Obsidian Left Ribbon (Activity Bar - Desktop/Tablet only) */}
          <nav
            id="obsidian-ribbon"
            className="hidden md:flex w-12 bg-[#020502] border-r border-[#0d3815] flex-col items-center py-2.5 justify-between shrink-0 z-30 overflow-y-auto no-scrollbar"
          >
            <div className="flex flex-col items-center gap-1.5 w-full">
              <MatrixTooltip
                title="Terminal Emulator"
                description="Bare-metal POSIX command console for Termux ARM64 host and diagnostics."
                category="TERMINAL"
                directTabId="terminal"
                iconId="terminal"
                quickCommands={["sv status", "termux-wake-lock", "taskset -p 0xf0 9142"]}
                guidancePrompt="How do bare-metal POSIX daemons execute under Termux without PRoot overhead?"
              >
                <button
                  type="button"
                  onClick={() => setActiveTab("terminal")}
                  className={`w-9 h-9 rounded flex items-center justify-center transition-all cursor-pointer ${
                    activeTab === "terminal"
                      ? "bg-[#001507] text-[#00ff66] border border-[#0d3815] shadow-sm shadow-[#00ff66]/10"
                      : "text-[#4ade80]/60 hover:text-[#86efac] hover:bg-[#001507]/40"
                  }`}
                >
                  <Terminal className="w-4 h-4" />
                </button>
              </MatrixTooltip>

              <MatrixTooltip
                title="Android Automation Hub"
                description="Tasker, MacroDroid, Termux:Tasker, Shizuku, ADB harnesses, deep-link intents, and idempotent webhook dispatcher."
                category="AUTOMATION"
                directTabId="automation"
                iconId="automation"
                quickCommands={["automation", "intent"]}
                guidancePrompt="How do I integrate Runix Forge with Tasker, MacroDroid, Termux:Tasker, and ADB?"
              >
                <button
                  type="button"
                  onClick={() => setActiveTab("automation")}
                  className={`w-9 h-9 rounded flex items-center justify-center transition-all cursor-pointer ${
                    activeTab === "automation"
                      ? "bg-[#001507] text-[#00ff66] border border-[#0d3815] shadow-sm shadow-[#00ff66]/10"
                      : "text-[#4ade80]/60 hover:text-[#86efac] hover:bg-[#001507]/40"
                  }`}
                >
                  <Workflow className="w-4 h-4" />
                </button>
              </MatrixTooltip>

              <MatrixTooltip
                title="3-Module Widget HUD Workstation"
                description="Collapsible & persistent moveable HUD supporting up to 3 coexisting plug-and-play modules with 6 presets."
                category="WIDGET HUD"
                directTabId="hud"
                iconId="hud"
                quickCommands={["hud", "f-invariant"]}
                guidancePrompt="How does the 3-module HUD coordinate plug-and-play presets and persistent views?"
              >
                <button
                  type="button"
                  onClick={() => setActiveTab("hud")}
                  className={`w-9 h-9 rounded flex items-center justify-center transition-all cursor-pointer ${
                    activeTab === "hud"
                      ? "bg-[#001507] text-[#00ff66] border border-[#0d3815] shadow-sm shadow-[#00ff66]/10"
                      : "text-[#4ade80]/60 hover:text-[#86efac] hover:bg-[#001507]/40"
                  }`}
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
              </MatrixTooltip>

              <MatrixTooltip
                title="System Telemetry & Micro-Sandbox"
                description="Live Snapdragon 8 Gen 2 detection, thermal throttling monitoring, and safe AI-governed parameter tuning."
                category="TELEMETRY"
                directTabId="telemetry"
                iconId="telemetry"
                quickCommands={["cat /sys/devices/virtual/thermal/thermal_zone*/temp", "dex-governor"]}
                guidancePrompt="What are the Snapdragon 8 Gen 2 Knox thermal throttling limits and core frequencies?"
              >
                <button
                  type="button"
                  onClick={() => setActiveTab("telemetry")}
                  className={`w-9 h-9 rounded flex items-center justify-center transition-all cursor-pointer ${
                    activeTab === "telemetry"
                      ? "bg-[#001507] text-[#00ff66] border border-[#0d3815] shadow-sm shadow-[#00ff66]/10"
                      : "text-[#4ade80]/60 hover:text-[#86efac] hover:bg-[#001507]/40"
                  }`}
                >
                  <Activity className="w-4 h-4" />
                </button>
              </MatrixTooltip>

              <MatrixTooltip
                title="Private Encrypted Mesh Server"
                description="Host a private WireGuard / Tailscale / Cloudflare micro-server on Termux with individual device credentials."
                category="NETWORK"
                directTabId="mesh_server"
                iconId="mesh_server"
                quickCommands={["ip link set wg0 mtu 1420", "wg show wg0 latest-handshakes"]}
                guidancePrompt="How does Noise_IKpsk2 and carrier CGNAT keepalive prevent packet drops?"
              >
                <button
                  type="button"
                  onClick={() => setActiveTab("mesh_server")}
                  className={`w-9 h-9 rounded flex items-center justify-center transition-all cursor-pointer ${
                    activeTab === "mesh_server"
                      ? "bg-[#001507] text-[#00ff66] border border-[#0d3815] shadow-sm shadow-[#00ff66]/10"
                      : "text-[#4ade80]/60 hover:text-[#86efac] hover:bg-[#001507]/40"
                  }`}
                >
                  <Shield className="w-4 h-4" />
                </button>
              </MatrixTooltip>

              <MatrixTooltip
                title="Autonomous AI Hardware Governor"
                description="Auto-detects Snapdragon 8 Gen 2, Adreno 740 GPU OpenCL, and dynamically optimizes all parameters."
                category="GOVERNANCE"
                directTabId="autonomous"
                iconId="autonomous"
                quickCommands={["taskset -p 0xf0 $(pgrep -f llama)", "nc -zv 127.0.0.1 8765"]}
                guidancePrompt="How does the autonomous AI governor offload 33 transformer layers to Adreno 740 GPU?"
              >
                <button
                  type="button"
                  onClick={() => setActiveTab("autonomous")}
                  className={`w-9 h-9 rounded flex items-center justify-center transition-all cursor-pointer ${
                    activeTab === "autonomous"
                      ? "bg-[#001507] text-[#00ff66] border border-[#0d3815] shadow-sm shadow-[#00ff66]/10"
                      : "text-[#4ade80]/60 hover:text-[#86efac] hover:bg-[#001507]/40"
                  }`}
                >
                  <Cpu className="w-4 h-4" />
                </button>
              </MatrixTooltip>

              <MatrixTooltip
                title="AI Core: Governance, Calibration, Troubleshooter & Memory"
                description="Live fleet governance audits, AI hardware calibration, streaming root-cause troubleshooting, and persistent memory vault."
                category="AI CORE"
                directTabId="ai_core"
                iconId="ai_core"
                quickCommands={["curl -s /api/ai/memory", "curl -s /api/ai/governance"]}
                guidancePrompt="How do persistent AI memory, governance audits, and streaming troubleshooting work together?"
              >
                <button
                  type="button"
                  onClick={() => setActiveTab("ai_core")}
                  className={`w-9 h-9 rounded flex items-center justify-center transition-all cursor-pointer ${
                    activeTab === "ai_core"
                      ? "bg-[#001507] text-[#00ff66] border border-[#0d3815] shadow-sm shadow-[#00ff66]/10"
                      : "text-[#4ade80]/60 hover:text-[#86efac] hover:bg-[#001507]/40"
                  }`}
                >
                  <BrainCircuit className="w-4 h-4" />
                </button>
              </MatrixTooltip>

              <MatrixTooltip
                title="AI Playbooks & Self-Healing"
                description="Autonomous gap detection, multi-choice remedies, self-learning reflection telemetry, and persistent connection memory."
                category="PLAYBOOKS"
                directTabId="playbooks"
                iconId="playbooks"
                quickCommands={["rm -f /tmp/yggdrasil_ipc.sock", "ping -c 3 10.77.0.2"]}
                guidancePrompt="How do actionable playbooks self-heal peer connections and log reflection telemetry?"
              >
                <button
                  type="button"
                  onClick={() => setActiveTab("playbooks")}
                  className={`w-9 h-9 rounded flex items-center justify-center transition-all cursor-pointer ${
                    activeTab === "playbooks"
                      ? "bg-[#001507] text-[#00ff66] border border-[#0d3815] shadow-sm shadow-[#00ff66]/10"
                      : "text-[#4ade80]/60 hover:text-[#86efac] hover:bg-[#001507]/40"
                  }`}
                >
                  <Brain className="w-4 h-4" />
                </button>
              </MatrixTooltip>

              <MatrixTooltip
                title="AI Vulnerability Auditor & CVE Defense"
                description="Cross-references dependencies against CVEs (NVD, CISA KEV, EPSS), developer authentication, digital asset protection, defensive scripts, and recovery playbooks."
                category="AUDITOR"
                directTabId="auditor"
                iconId="auditor"
                quickCommands={["cargo audit", "python3 audit_memory_safety.py"]}
                guidancePrompt="How does the AI Vulnerability Auditor correlate CVEs against CISA KEV and EPSS statistics?"
              >
                <button
                  type="button"
                  onClick={() => setActiveTab("auditor")}
                  className={`w-9 h-9 rounded flex items-center justify-center transition-all cursor-pointer ${
                    activeTab === "auditor"
                      ? "bg-[#001507] text-[#00ff66] border border-[#0d3815] shadow-sm shadow-[#00ff66]/10"
                      : "text-[#4ade80]/60 hover:text-[#86efac] hover:bg-[#001507]/40"
                  }`}
                >
                  <ShieldAlert className="w-4 h-4" />
                </button>
              </MatrixTooltip>

              <MatrixTooltip
                title="Synthesizer"
                description="AI code generator for zero-placeholder bare-metal POSIX daemons."
                category="SYNTHESIS"
                directTabId="synthesizer"
                iconId="synthesizer"
                quickCommands={["bash $HOME/.yggdrasil/bin/worker.sh", "sv restart yggdrasil-worker"]}
                guidancePrompt="How does the zero-placeholder synthesizer guarantee strict idempotency f(f(x))=f(x)?"
              >
                <button
                  type="button"
                  onClick={() => setActiveTab("synthesizer")}
                  className={`w-9 h-9 rounded flex items-center justify-center transition-all cursor-pointer ${
                    activeTab === "synthesizer"
                      ? "bg-[#001507] text-[#00ff66] border border-[#0d3815] shadow-sm shadow-[#00ff66]/10"
                      : "text-[#4ade80]/60 hover:text-[#86efac] hover:bg-[#001507]/40"
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                </button>
              </MatrixTooltip>

              <MatrixTooltip
                title="ProjectBuilder Engine"
                description="Synthesize multi-file project boilerplates: Rust CLI, Android Service, or Ubuntu Utility."
                category="BUILDER"
                directTabId="project_builder"
                iconId="project_builder"
                quickCommands={["cargo build --release", "./build.sh"]}
                guidancePrompt="How does ProjectBuilder generate multi-file Rust CLI and Android services?"
              >
                <button
                  type="button"
                  onClick={() => setActiveTab("project_builder")}
                  className={`w-9 h-9 rounded flex items-center justify-center transition-all cursor-pointer ${
                    activeTab === "project_builder"
                      ? "bg-[#001507] text-[#00ff66] border border-[#0d3815] shadow-sm shadow-[#00ff66]/10"
                      : "text-[#4ade80]/60 hover:text-[#86efac] hover:bg-[#001507]/40"
                  }`}
                >
                  <FolderGit2 className="w-4 h-4" />
                </button>
              </MatrixTooltip>

              <MatrixTooltip
                title="Canonical Scaffolds"
                description="Pre-verified production templates for runit, SQLite WAL, and ARM64 Edge AI."
                category="LIBRARY"
                directTabId="canonical"
                iconId="canonical"
                quickCommands={["cat $HOME/.yggdrasil/scaffolds/runit.sh", "chmod 755 runit.sh"]}
                guidancePrompt="What canonical scaffolds are pre-verified for Termux runit and SQLite WAL?"
              >
                <button
                  type="button"
                  onClick={() => setActiveTab("canonical")}
                  className={`w-9 h-9 rounded flex items-center justify-center transition-all cursor-pointer ${
                    activeTab === "canonical"
                      ? "bg-[#001507] text-[#00ff66] border border-[#0d3815] shadow-sm shadow-[#00ff66]/10"
                      : "text-[#4ade80]/60 hover:text-[#86efac] hover:bg-[#001507]/40"
                  }`}
                >
                  <Layers className="w-4 h-4" />
                </button>
              </MatrixTooltip>

              <MatrixTooltip
                title="Enhancements Suite"
                description="Snap-Governor CPU Pinning, SIGHUP Handover, WAL Compactor, and Lock-Free SHM."
                category="ENHANCEMENTS"
                directTabId="enhancements"
                iconId="enhancements"
                quickCommands={["sqlite3 tasks.db 'PRAGMA wal_checkpoint(TRUNCATE);'", "kill -SIGHUP $(pgrep worker)"]}
                guidancePrompt="How do lock-free POSIX SHM buffers achieve sub-microsecond token streaming?"
              >
                <button
                  type="button"
                  onClick={() => setActiveTab("enhancements")}
                  className={`w-9 h-9 rounded flex items-center justify-center transition-all cursor-pointer ${
                    activeTab === "enhancements"
                      ? "bg-[#001507] text-[#00ff66] border border-[#0d3815] shadow-sm shadow-[#00ff66]/10"
                      : "text-[#4ade80]/60 hover:text-[#86efac] hover:bg-[#001507]/40"
                  }`}
                >
                  <Zap className="w-4 h-4" />
                </button>
              </MatrixTooltip>

              <MatrixTooltip
                title="Systemd ⇄ Runit Transpiler"
                description="Bidirectional translator between Ubuntu .service and Termux runit."
                category="TRANSPILER"
                directTabId="transpiler"
                iconId="transpiler"
                quickCommands={["systemctl --user status", "sv status"]}
                guidancePrompt="How does bidirectional translation between Ubuntu systemd and Termux runit work?"
              >
                <button
                  type="button"
                  onClick={() => setActiveTab("transpiler")}
                  className={`w-9 h-9 rounded flex items-center justify-center transition-all cursor-pointer ${
                    activeTab === "transpiler"
                      ? "bg-[#001507] text-[#00ff66] border border-[#0d3815] shadow-sm shadow-[#00ff66]/10"
                      : "text-[#4ade80]/60 hover:text-[#86efac] hover:bg-[#001507]/40"
                  }`}
                >
                  <ArrowLeftRight className="w-4 h-4" />
                </button>
              </MatrixTooltip>

              <MatrixTooltip
                title="Idempotency Remediator"
                description="AST invariant patcher converting scripts to strict f(f(x))=f(x)."
                category="REMEDIATOR"
                directTabId="remediator"
                iconId="remediator"
                quickCommands={["diff -u unsafe.sh healed.sh", "f-invariant"]}
                guidancePrompt="How does the AST remediator patch non-idempotent blind appends into atomic swappers?"
              >
                <button
                  type="button"
                  onClick={() => setActiveTab("remediator")}
                  className={`w-9 h-9 rounded flex items-center justify-center transition-all cursor-pointer ${
                    activeTab === "remediator"
                      ? "bg-[#001507] text-[#00ff66] border border-[#0d3815] shadow-sm shadow-[#00ff66]/10"
                      : "text-[#4ade80]/60 hover:text-[#86efac] hover:bg-[#001507]/40"
                  }`}
                >
                  <GitCompare className="w-4 h-4" />
                </button>
              </MatrixTooltip>

              <MatrixTooltip
                title="Grey_Matrix Stager"
                description="Self-extracting quarantine packager with SHA-256 integrity and atomic promotion."
                category="STAGER"
                directTabId="stager"
                iconId="stager"
                quickCommands={["sha256sum payload.tar.gz", "tar -tzf payload.tar.gz"]}
                guidancePrompt="How does the self-extracting Grey_Matrix quarantine zone enforce atomic promotion?"
              >
                <button
                  type="button"
                  onClick={() => setActiveTab("stager")}
                  className={`w-9 h-9 rounded flex items-center justify-center transition-all cursor-pointer ${
                    activeTab === "stager"
                      ? "bg-[#001507] text-[#00ff66] border border-[#0d3815] shadow-sm shadow-[#00ff66]/10"
                      : "text-[#4ade80]/60 hover:text-[#86efac] hover:bg-[#001507]/40"
                  }`}
                >
                  <Package className="w-4 h-4" />
                </button>
              </MatrixTooltip>

              <MatrixTooltip
                title="Invariants Linter"
                description="Static analysis engine checking zero-container rules & POSIX boundaries."
                category="LINTER"
                directTabId="validator"
                iconId="validator"
                quickCommands={["grep -rnE '>>' .", "shellcheck -s bash worker.sh"]}
                guidancePrompt="What static analysis invariant rules enforce the zero-container mandate?"
              >
                <button
                  type="button"
                  onClick={() => setActiveTab("validator")}
                  className={`w-9 h-9 rounded flex items-center justify-center transition-all cursor-pointer relative ${
                    activeTab === "validator"
                      ? "bg-[#001507] text-[#00ff66] border border-[#0d3815] shadow-sm shadow-[#00ff66]/10"
                      : "text-[#4ade80]/60 hover:text-[#86efac] hover:bg-[#001507]/40"
                  }`}
                >
                  <ShieldCheck className="w-4 h-4" />
                  {criticalFails > 0 ? (
                    <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#ef4444] animate-ping" />
                  ) : null}
                </button>
              </MatrixTooltip>

              <div className="w-6 h-[1px] bg-[#0d3815] my-1" />

              <MatrixTooltip
                title="PlanView"
                description="Phased execution topology, task DAG, and convergence verification commands."
                category="PLANNING"
                directTabId="plan"
                iconId="plan"
                quickCommands={["cat DAG.md", "sv status"]}
                guidancePrompt="Explain the phased execution topology and task dependency DAG."
              >
                <button
                  type="button"
                  onClick={() => setActiveTab("plan")}
                  className={`w-9 h-9 rounded flex items-center justify-center transition-all cursor-pointer ${
                    activeTab === "plan"
                      ? "bg-[#001507] text-[#00ff66] border border-[#0d3815] shadow-sm shadow-[#00ff66]/10"
                      : "text-[#4ade80]/60 hover:text-[#86efac] hover:bg-[#001507]/40"
                  }`}
                >
                  <ListTodo className="w-4 h-4" />
                </button>
              </MatrixTooltip>

              <MatrixTooltip
                title="IntelligenceGuide"
                description="Obsidian knowledge vault detailing invariant rules & architecture guidelines."
                category="KNOWLEDGE"
                directTabId="intelligence"
                iconId="intelligence"
                quickCommands={["cat intelligence_guide.md"]}
                guidancePrompt="What are the foundational constitutional guidelines of Runix Forge?"
              >
                <button
                  type="button"
                  onClick={() => setActiveTab("intelligence")}
                  className={`w-9 h-9 rounded flex items-center justify-center transition-all cursor-pointer ${
                    activeTab === "intelligence"
                      ? "bg-[#001507] text-[#00ff66] border border-[#0d3815] shadow-sm shadow-[#00ff66]/10"
                      : "text-[#4ade80]/60 hover:text-[#86efac] hover:bg-[#001507]/40"
                  }`}
                >
                  <BookOpen className="w-4 h-4" />
                </button>
              </MatrixTooltip>
            </div>

            {/* Bottom of Ribbon */}
            <div className="flex flex-col items-center gap-1.5 w-full">
              <MatrixTooltip
                title="Runix Forge Arcane Sigil & Release Center"
                description="View scored capability evaluations (99.7%), download .tar.gz / .zip packages, and inspect SHA256 checksums."
                category="BRAND & RELEASE"
              >
                <button
                  type="button"
                  onClick={() => setShowReleaseModal(true)}
                  className="w-9 h-9 rounded-full flex items-center justify-center p-0.5 border border-[#c084fc]/60 hover:border-[#c084fc] shadow-[0_0_8px_rgba(192,132,252,0.4)] hover:shadow-[0_0_12px_rgba(192,132,252,0.8)] transition-all cursor-pointer overflow-hidden bg-[#000000]"
                >
                  <div className="relative w-full h-full rounded-full overflow-hidden">
                    <Image
                      src="/brand-sigil.webp"
                      alt="Runix Forge Brand Sigil"
                      fill
                      sizes="36px"
                      className="object-cover"
                    />
                  </div>
                </button>
              </MatrixTooltip>

              <MatrixTooltip
                title="System Instruction Profile"
                description="Google AI Studio instruction specification profile."
                category="METADATA"
              >
                <button
                  type="button"
                  onClick={() => setActiveTab("profile")}
                  className={`w-9 h-9 rounded flex items-center justify-center transition-all cursor-pointer ${
                    activeTab === "profile"
                      ? "bg-[#001507] text-[#00ff66] border border-[#0d3815]"
                      : "text-[#4ade80]/60 hover:text-[#86efac] hover:bg-[#001507]/40"
                  }`}
                >
                  <FileText className="w-4 h-4" />
                </button>
              </MatrixTooltip>
            </div>
          </nav>

          {/* Central Workspace Container */}
          <div className="flex-1 flex flex-col bg-[#000000] overflow-hidden">
            {/* Obsidian Tab Bar (Desktop/Tablet only - mobile uses bottom thumb nav + sheet) */}
            <div className="hidden md:flex h-9 border-b border-[#0d3815] bg-[#020502] items-center px-2 gap-1 overflow-x-auto no-scrollbar shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab("terminal")}
                className={`px-3 py-1 text-xs font-mono rounded-t flex items-center gap-1.5 transition-all cursor-pointer border-t border-x whitespace-nowrap shrink-0 ${
                  activeTab === "terminal"
                    ? "bg-[#001507] text-[#ffffff] border-[#0d3815] font-semibold relative after:absolute after:bottom-[-1px] after:left-0 after:right-0 after:h-[2px] after:bg-[#00ff66]"
                    : "bg-[#040e06]/60 text-[#4ade80]/60 border-transparent hover:text-[#86efac]"
                }`}
              >
                <Terminal className="w-3.5 h-3.5 text-[#00ff66]" />
                <span>terminal.posix</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("automation")}
                className={`px-3 py-1 text-xs font-mono rounded-t flex items-center gap-1.5 transition-all cursor-pointer border-t border-x whitespace-nowrap shrink-0 ${
                  activeTab === "automation"
                    ? "bg-[#001507] text-[#ffffff] border-[#0d3815] font-semibold relative after:absolute after:bottom-[-1px] after:left-0 after:right-0 after:h-[2px] after:bg-[#00ff66]"
                    : "bg-[#040e06]/60 text-[#4ade80]/60 border-transparent hover:text-[#86efac]"
                }`}
              >
                <Workflow className="w-3.5 h-3.5 text-[#00ff66]" />
                <span>automation.apk</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("hud")}
                className={`px-3 py-1 text-xs font-mono rounded-t flex items-center gap-1.5 transition-all cursor-pointer border-t border-x ${
                  activeTab === "hud"
                    ? "bg-[#001507] text-[#ffffff] border-[#0d3815] font-semibold relative after:absolute after:bottom-[-1px] after:left-0 after:right-0 after:h-[2px] after:bg-[#00ff66]"
                    : "bg-[#040e06]/60 text-[#4ade80]/60 border-transparent hover:text-[#86efac]"
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5 text-[#00ff66]" />
                <span>hud.matrix</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("telemetry")}
                className={`px-3 py-1 text-xs font-mono rounded-t flex items-center gap-1.5 transition-all cursor-pointer border-t border-x ${
                  activeTab === "telemetry"
                    ? "bg-[#001507] text-[#ffffff] border-[#0d3815] font-semibold relative after:absolute after:bottom-[-1px] after:left-0 after:right-0 after:h-[2px] after:bg-[#00ff66]"
                    : "bg-[#040e06]/60 text-[#4ade80]/60 border-transparent hover:text-[#86efac]"
                }`}
              >
                <Activity className="w-3.5 h-3.5 text-[#00ff66]" />
                <span>telemetry.hw</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("mesh_server")}
                className={`px-3 py-1 text-xs font-mono rounded-t flex items-center gap-1.5 transition-all cursor-pointer border-t border-x ${
                  activeTab === "mesh_server"
                    ? "bg-[#001507] text-[#ffffff] border-[#0d3815] font-semibold relative after:absolute after:bottom-[-1px] after:left-0 after:right-0 after:h-[2px] after:bg-[#00ff66]"
                    : "bg-[#040e06]/60 text-[#4ade80]/60 border-transparent hover:text-[#86efac]"
                }`}
              >
                <Shield className="w-3.5 h-3.5 text-[#00ff66]" />
                <span>mesh_server.vpn</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("autonomous")}
                className={`px-3 py-1 text-xs font-mono rounded-t flex items-center gap-1.5 transition-all cursor-pointer border-t border-x ${
                  activeTab === "autonomous"
                    ? "bg-[#001507] text-[#ffffff] border-[#0d3815] font-semibold relative after:absolute after:bottom-[-1px] after:left-0 after:right-0 after:h-[2px] after:bg-[#00ff66]"
                    : "bg-[#040e06]/60 text-[#4ade80]/60 border-transparent hover:text-[#86efac]"
                }`}
              >
                <Cpu className="w-3.5 h-3.5 text-[#00ff66]" />
                <span>autonomous.ai</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("ai_core")}
                className={`px-3 py-1 text-xs font-mono rounded-t flex items-center gap-1.5 transition-all cursor-pointer border-t border-x ${
                  activeTab === "ai_core"
                    ? "bg-[#001507] text-[#ffffff] border-[#0d3815] font-semibold relative after:absolute after:bottom-[-1px] after:left-0 after:right-0 after:h-[2px] after:bg-[#00ff66]"
                    : "bg-[#040e06]/60 text-[#4ade80]/60 border-transparent hover:text-[#86efac]"
                }`}
              >
                <BrainCircuit className="w-3.5 h-3.5 text-[#00ff66]" />
                <span>ai-core.ai</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("playbooks")}
                className={`px-3 py-1 text-xs font-mono rounded-t flex items-center gap-1.5 transition-all cursor-pointer border-t border-x ${
                  activeTab === "playbooks"
                    ? "bg-[#001507] text-[#ffffff] border-[#0d3815] font-semibold relative after:absolute after:bottom-[-1px] after:left-0 after:right-0 after:h-[2px] after:bg-[#00ff66]"
                    : "bg-[#040e06]/60 text-[#4ade80]/60 border-transparent hover:text-[#86efac]"
                }`}
              >
                <Brain className="w-3.5 h-3.5 text-[#00ff66]" />
                <span>playbooks.ai</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("auditor")}
                className={`px-3 py-1 text-xs font-mono rounded-t flex items-center gap-1.5 transition-all cursor-pointer border-t border-x ${
                  activeTab === "auditor"
                    ? "bg-[#001507] text-[#ffffff] border-[#0d3815] font-semibold relative after:absolute after:bottom-[-1px] after:left-0 after:right-0 after:h-[2px] after:bg-[#00ff66]"
                    : "bg-[#040e06]/60 text-[#4ade80]/60 border-transparent hover:text-[#86efac]"
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5 text-[#00ff66]" />
                <span>auditor.cve</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("synthesizer")}
                className={`px-3 py-1 text-xs font-mono rounded-t flex items-center gap-1.5 transition-all cursor-pointer border-t border-x ${
                  activeTab === "synthesizer"
                    ? "bg-[#001507] text-[#ffffff] border-[#0d3815] font-semibold relative after:absolute after:bottom-[-1px] after:left-0 after:right-0 after:h-[2px] after:bg-[#00ff66]"
                    : "bg-[#040e06]/60 text-[#4ade80]/60 border-transparent hover:text-[#86efac]"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-[#00ff66]" />
                <span>synthesizer.sh</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("project_builder")}
                className={`px-3 py-1 text-xs font-mono rounded-t flex items-center gap-1.5 transition-all cursor-pointer border-t border-x ${
                  activeTab === "project_builder"
                    ? "bg-[#001507] text-[#ffffff] border-[#0d3815] font-semibold relative after:absolute after:bottom-[-1px] after:left-0 after:right-0 after:h-[2px] after:bg-[#00ff66]"
                    : "bg-[#040e06]/60 text-[#4ade80]/60 border-transparent hover:text-[#86efac]"
                }`}
              >
                <FolderGit2 className="w-3.5 h-3.5 text-[#00ff66]" />
                <span>project_builder.rs</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("canonical")}
                className={`px-3 py-1 text-xs font-mono rounded-t flex items-center gap-1.5 transition-all cursor-pointer border-t border-x ${
                  activeTab === "canonical"
                    ? "bg-[#001507] text-[#ffffff] border-[#0d3815] font-semibold relative after:absolute after:bottom-[-1px] after:left-0 after:right-0 after:h-[2px] after:bg-[#00ff66]"
                    : "bg-[#040e06]/60 text-[#4ade80]/60 border-transparent hover:text-[#86efac]"
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-[#00ff66]" />
                <span>scaffolds.vault</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("enhancements")}
                className={`px-3 py-1 text-xs font-mono rounded-t flex items-center gap-1.5 transition-all cursor-pointer border-t border-x ${
                  activeTab === "enhancements"
                    ? "bg-[#001507] text-[#ffffff] border-[#0d3815] font-semibold relative after:absolute after:bottom-[-1px] after:left-0 after:right-0 after:h-[2px] after:bg-[#00ff66]"
                    : "bg-[#040e06]/60 text-[#4ade80]/60 border-transparent hover:text-[#86efac]"
                }`}
              >
                <Zap className="w-3.5 h-3.5 text-[#00ff66]" />
                <span>enhancements.perf</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("transpiler")}
                className={`px-3 py-1 text-xs font-mono rounded-t flex items-center gap-1.5 transition-all cursor-pointer border-t border-x ${
                  activeTab === "transpiler"
                    ? "bg-[#001507] text-[#ffffff] border-[#0d3815] font-semibold relative after:absolute after:bottom-[-1px] after:left-0 after:right-0 after:h-[2px] after:bg-[#00ff66]"
                    : "bg-[#040e06]/60 text-[#4ade80]/60 border-transparent hover:text-[#86efac]"
                }`}
              >
                <ArrowLeftRight className="w-3.5 h-3.5 text-[#86efac]" />
                <span>transpiler.sysd</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("remediator")}
                className={`px-3 py-1 text-xs font-mono rounded-t flex items-center gap-1.5 transition-all cursor-pointer border-t border-x ${
                  activeTab === "remediator"
                    ? "bg-[#001507] text-[#ffffff] border-[#0d3815] font-semibold relative after:absolute after:bottom-[-1px] after:left-0 after:right-0 after:h-[2px] after:bg-[#00ff66]"
                    : "bg-[#040e06]/60 text-[#4ade80]/60 border-transparent hover:text-[#86efac]"
                }`}
              >
                <GitCompare className="w-3.5 h-3.5 text-[#86efac]" />
                <span>remediator.diff</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("stager")}
                className={`px-3 py-1 text-xs font-mono rounded-t flex items-center gap-1.5 transition-all cursor-pointer border-t border-x ${
                  activeTab === "stager"
                    ? "bg-[#001507] text-[#ffffff] border-[#0d3815] font-semibold relative after:absolute after:bottom-[-1px] after:left-0 after:right-0 after:h-[2px] after:bg-[#00ff66]"
                    : "bg-[#040e06]/60 text-[#4ade80]/60 border-transparent hover:text-[#86efac]"
                }`}
              >
                <Package className="w-3.5 h-3.5 text-[#00ff66]" />
                <span>grey_matrix.stager</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("validator")}
                className={`px-3 py-1 text-xs font-mono rounded-t flex items-center gap-1.5 transition-all cursor-pointer border-t border-x ${
                  activeTab === "validator"
                    ? "bg-[#001507] text-[#ffffff] border-[#0d3815] font-semibold relative after:absolute after:bottom-[-1px] after:left-0 after:right-0 after:h-[2px] after:bg-[#00ff66]"
                    : "bg-[#040e06]/60 text-[#4ade80]/60 border-transparent hover:text-[#86efac]"
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#00ff66]" />
                <span>invariants.lint</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("plan")}
                className={`px-3 py-1 text-xs font-mono rounded-t flex items-center gap-1.5 transition-all cursor-pointer border-t border-x ${
                  activeTab === "plan"
                    ? "bg-[#001507] text-[#ffffff] border-[#0d3815] font-semibold relative after:absolute after:bottom-[-1px] after:left-0 after:right-0 after:h-[2px] after:bg-[#00ff66]"
                    : "bg-[#040e06]/60 text-[#4ade80]/60 border-transparent hover:text-[#86efac]"
                }`}
              >
                <ListTodo className="w-3.5 h-3.5 text-[#00ff66]" />
                <span>plan_view.dag</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("intelligence")}
                className={`px-3 py-1 text-xs font-mono rounded-t flex items-center gap-1.5 transition-all cursor-pointer border-t border-x ${
                  activeTab === "intelligence"
                    ? "bg-[#001507] text-[#ffffff] border-[#0d3815] font-semibold relative after:absolute after:bottom-[-1px] after:left-0 after:right-0 after:h-[2px] after:bg-[#00ff66]"
                    : "bg-[#040e06]/60 text-[#4ade80]/60 border-transparent hover:text-[#86efac]"
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 text-[#86efac]" />
                <span>intelligence_guide.md</span>
              </button>
            </div>

            {/* Optional Persistent Top HUD Strip (when pinned and not on the full HUD tab) */}
            {showPersistentHud && activeTab !== "hud" && (
              <div className="border-b border-[#0d3815] bg-[#020502]/95 p-3 shrink-0 max-h-[360px] overflow-y-auto">
                <div className="flex items-center justify-between pb-1.5 mb-2 border-b border-[#0d3815]/60 text-[10px] text-[#4ade80]/70">
                  <span className="flex items-center gap-1 font-bold text-[#39ff14]">
                    <LayoutGrid className="w-3 h-3" />
                    PERSISTENT 3-MODULE WIDGET HUD
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPersistentHud(false)}
                    className="text-[#4ade80]/60 hover:text-[#ffffff] cursor-pointer"
                  >
                    Minimize HUD ✕
                  </button>
                </div>
                <ModularWidgetHud onNavigateToTab={(tabId) => setActiveTab(tabId as TabType)} />
              </div>
            )}

            {/* Active Workspace View Floor */}
            <div className="flex-1 overflow-y-auto touch-scroll p-3 md:p-4 pb-20 md:pb-4 bg-[#000000]">
              {/* TAB 0.02: ANDROID AUTOMATION HUB */}
              {activeTab === "automation" && (
                <div id="android-automation-view">
                  <AndroidAutomationHub
                    onNavigateToTab={(tabId) => setActiveTab(tabId as TabType)}
                    initialAction={initialAutomationAction}
                  />
                </div>
              )}

              {/* TAB 0.05: MODULAR WIDGET HUD WORKSTATION */}
              {activeTab === "hud" && (
                <div id="modular-widget-hud-view" className="max-w-7xl mx-auto space-y-4">
                  <div className="bg-[#020502] border border-[#0d3815] rounded p-3 flex items-center justify-between">
                    <div>
                      <h2 className="text-xs font-bold text-[#ffffff] uppercase tracking-wider flex items-center gap-1.5">
                        <LayoutGrid className="w-4 h-4 text-[#00ff66]" />
                        Modular Widget HUD Workstation
                      </h2>
                      <p className="text-[11px] text-[#4ade80]/70 mt-0.5">
                        Simultaneously view, scale, and interact with up to 3 live subsystems with 6 pre-configured operational presets.
                      </p>
                    </div>
                  </div>
                  <ModularWidgetHud onNavigateToTab={(tabId) => setActiveTab(tabId as TabType)} />
                </div>
              )}

              {/* TAB 0: TERMINAL EMULATOR */}
              {activeTab === "terminal" && (
                <div id="terminal-view" className="h-full max-w-7xl mx-auto flex flex-col">
                  <TerminalEmulator />
                </div>
              )}

              {/* TAB 0.2: SYSTEM TELEMETRY & MICRO-SANDBOX */}
              {activeTab === "telemetry" && (
                <div id="system-telemetry-view">
                  <SystemTelemetry />
                </div>
              )}

              {/* TAB 0.3: PRIVATE ENCRYPTED MESH SERVER */}
              {activeTab === "mesh_server" && (
                <div id="mesh-server-view">
                  <PrivateMeshServer />
                </div>
              )}

              {/* TAB 0.5: AUTONOMOUS HARDWARE & AI GOVERNOR */}
              {activeTab === "autonomous" && (
                <div id="autonomous-governance-view">
                  <AutonomousGovernanceSuite />
                </div>
              )}

              {/* TAB 0.55: AI CORE (GOVERNANCE, CALIBRATION, TROUBLESHOOTING & MEMORY) */}
              {activeTab === "ai_core" && (
                <div id="ai-core-view">
                  <AiIntelligenceSuite />
                </div>
              )}

              {/* TAB 0.6: AI PLAYBOOKS & SELF-HEALING TELEMETRY */}
              {activeTab === "playbooks" && (
                <div id="playbooks-view">
                  <AIPlaybooksSelfHealing />
                </div>
              )}

              {/* TAB 0.7: AI VULNERABILITY AUDITOR & CVE DEFENSE */}
              {activeTab === "auditor" && (
                <div id="vulnerability-auditor-view">
                  <AIVulnerabilityAuditor />
                </div>
              )}

              {/* TAB 1: SYNTHESIZER */}
              {activeTab === "synthesizer" && (
                <div id="synthesizer-view" className="space-y-4 max-w-7xl mx-auto">
                  {/* Preset Buttons Header */}
                  <div className="bg-[#020502] border border-[#0d3815] rounded p-3">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#86efac] flex items-center gap-1.5">
                        <Cpu className="w-3.5 h-3.5 text-[#00ff66]" />
                        Architectural Synthesizer Directives (Zero-Placeholder Mode)
                      </span>
                      <span className="text-[10px] text-[#4ade80]/60">Select target preset to pre-fill</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setTargetPlatform("termux_arm64");
                          setModuleType("bash_daemon");
                          setPrompt(
                            "Write a bare-metal Termux runit worker daemon on ARM64 Samsung Galaxy Tab S9 that initializes an SQLite database with WAL and 256MB memory-mapped I/O, acquires termux-wake-lock, traps SIGTERM/SIGINT to release locks, and processes an idempotent task queue."
                          );
                        }}
                        className="text-left p-2.5 rounded bg-[#040e06] border border-[#0d3815] hover:border-[#00ff66]/60 hover:bg-[#001507] transition-all text-xs cursor-pointer group"
                      >
                        <div className="flex items-center gap-1.5 text-[#ffffff] font-medium group-hover:text-[#00ff66]">
                          <Smartphone className="w-3.5 h-3.5 text-[#00ff66]" />
                          <span>Termux Runit Daemon</span>
                        </div>
                        <p className="text-[10px] text-[#4ade80]/70 mt-1 line-clamp-2">
                          Wake-lock lifecycle, POSIX traps, runit supervision, and SQLite WAL pragma.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setTargetPlatform("universal_posix");
                          setModuleType("rust_cli");
                          setPrompt(
                            "Write a production-grade, zero-overhead Rust CLI utility that prints 'Hello, World!' with explicit error handling (thiserror/anyhow), clap CLI argument parsing, Cargo.toml dependency declarations, Termux $PREFIX/$HOME environment validation, and POSIX ExitCode."
                          );
                        }}
                        className="text-left p-2.5 rounded bg-[#040e06] border border-[#0d3815] hover:border-[#00ff66]/60 hover:bg-[#001507] transition-all text-xs cursor-pointer group"
                      >
                        <div className="flex items-center gap-1.5 text-[#ffffff] font-medium group-hover:text-[#00ff66]">
                          <FileCode className="w-3.5 h-3.5 text-[#00ff66]" />
                          <span>Rust CLI Utility</span>
                        </div>
                        <p className="text-[10px] text-[#4ade80]/70 mt-1 line-clamp-2">
                          Hello World CLI with anyhow/thiserror, clap flags, Cargo.toml, and $PREFIX gate.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setTargetPlatform("termux_arm64");
                          setModuleType("bash_script");
                          setPrompt(
                            "Create a native ARM64 llama.cpp daemon for Snapdragon 8 Gen 2 in Termux that queries termux-battery-status to adjust thread count (8 threads when DeX docked/plugged in, 4 on battery), opens a Unix domain socket at /tmp/llama_edge.sock, and implements clean wake-lock release on SIGTERM."
                          );
                        }}
                        className="text-left p-2.5 rounded bg-[#040e06] border border-[#0d3815] hover:border-[#00ff66]/60 hover:bg-[#001507] transition-all text-xs cursor-pointer group"
                      >
                        <div className="flex items-center gap-1.5 text-[#ffffff] font-medium group-hover:text-[#00ff66]">
                          <Cpu className="w-3.5 h-3.5 text-[#86efac]" />
                          <span>Snapdragon Edge LLM</span>
                        </div>
                        <p className="text-[10px] text-[#4ade80]/70 mt-1 line-clamp-2">
                          Snapdragon 8 Gen 2 battery governor, NEON/dotprod flags, and Unix socket.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setTargetPlatform("termux_arm64");
                          setModuleType("bash_script");
                          setPrompt(
                            "Write an idempotent Termux:Boot startup hook for ~/.termux/boot/01_yggdrasil_boot.sh that acquires termux-wake-lock, cleans stale socket locks, checks runit service status, and spawns a detached headless tmux workspace with multi-window monitoring."
                          );
                        }}
                        className="text-left p-2.5 rounded bg-[#040e06] border border-[#0d3815] hover:border-[#00ff66]/60 hover:bg-[#001507] transition-all text-xs cursor-pointer group"
                      >
                        <div className="flex items-center gap-1.5 text-[#ffffff] font-medium group-hover:text-[#00ff66]">
                          <Zap className="w-3.5 h-3.5 text-[#00ff66]" />
                          <span>Termux:Boot & Tmux</span>
                        </div>
                        <p className="text-[10px] text-[#4ade80]/70 mt-1 line-clamp-2">
                          Headless multiplexed recovery on device boot, dead socket purging, and runit check.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setTargetPlatform("universal_posix");
                          setModuleType("bash_script");
                          setPrompt(
                            "Generate a Grey_Matrix self-extracting quarantine stager script for deploying worker artifacts with SHA-256 integrity verification, pre-flight syntax checks (bash -n / py_compile), and an atomic promotion flag."
                          );
                        }}
                        className="text-left p-2.5 rounded bg-[#040e06] border border-[#0d3815] hover:border-[#00ff66]/60 hover:bg-[#001507] transition-all text-xs cursor-pointer group"
                      >
                        <div className="flex items-center gap-1.5 text-[#ffffff] font-medium group-hover:text-[#00ff66]">
                          <Package className="w-3.5 h-3.5 text-[#00ff66]" />
                          <span>Grey_Matrix Stager</span>
                        </div>
                        <p className="text-[10px] text-[#4ade80]/70 mt-1 line-clamp-2">
                          Self-extracting payload, SHA-256 checksums, pre-flight checks, and atomic swap.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setTargetPlatform("termux_arm64");
                          setModuleType("android_automation");
                          setPrompt(
                            "Write an idempotent Termux:Tasker automation hook script that acquires termux-wake-lock, reads battery and thermal telemetry via termux-battery-status, dispatches a JSON payload with a deterministic idempotencyKey to /api/automation/dispatch, validates the response with jq, logs results atomically, and returns exact POSIX exit codes for Tasker/MacroDroid chaining."
                          );
                        }}
                        className="text-left p-2.5 rounded bg-[#040e06] border border-[#00ff66]/40 hover:border-[#00ff66] hover:bg-[#001507] transition-all text-xs cursor-pointer group sm:col-span-2 lg:col-span-5"
                      >
                        <div className="flex items-center gap-1.5 text-[#00ff66] font-bold">
                          <Workflow className="w-3.5 h-3.5" />
                          <span>Android Automation Hook (Tasker / MacroDroid / Termux:Tasker / Shizuku)</span>
                        </div>
                        <p className="text-[10px] text-[#4ade80]/75 mt-1">
                          Idempotent webhook dispatch, Android Intent broadcast triggers, wake-lock lifecycle, and POSIX exit codes.
                        </p>
                      </button>
                    </div>
                  </div>

                  {/* Dual Column Workspace */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    {/* Left Directives Column */}
                    <div className="lg:col-span-5 space-y-3">
                      <div className="bg-[#020502] border border-[#0d3815] rounded p-3.5 space-y-3">
                        <div className="flex items-center justify-between border-b border-[#0d3815] pb-2">
                          <h4 className="text-xs font-bold text-[#ffffff] flex items-center gap-1.5">
                            <Code2 className="w-3.5 h-3.5 text-[#00ff66]" />
                            Synthesis Configuration
                          </h4>
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#001507] text-[#86efac] border border-[#0d3815]">
                            f(f(x))=f(x)
                          </span>
                        </div>

                        {/* Target Runtime */}
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-[#86efac]">Target Runtime</label>
                          <select
                            value={targetPlatform}
                            onChange={(e) => setTargetPlatform(e.target.value)}
                            className="w-full bg-[#001507] border border-[#0d3815] rounded px-2.5 py-1.5 text-xs text-[#ffffff] focus:outline-none focus:border-[#00ff66] cursor-pointer"
                          >
                            <option value="termux_arm64">Samsung Galaxy Tab S9 (ARM64 Termux Bare-Metal)</option>
                            <option value="ubuntu_linux">HP 470 G9 (Ubuntu Linux Master)</option>
                            <option value="universal_posix">Universal POSIX / Dual-Target Cross-Platform</option>
                          </select>
                        </div>

                        {/* Module Architecture */}
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-[#86efac]">Module Architecture</label>
                          <select
                            value={moduleType}
                            onChange={(e) => setModuleType(e.target.value)}
                            className="w-full bg-[#001507] border border-[#0d3815] rounded px-2.5 py-1.5 text-xs text-[#ffffff] focus:outline-none focus:border-[#00ff66] cursor-pointer"
                          >
                            <option value="rust_cli">Rust Bare-Metal CLI Utility (Cargo / clap / thiserror)</option>
                            <option value="bash_daemon">Runit / POSIX Background Daemon (Bash)</option>
                            <option value="sqlite_persistence">Embedded SQLite WAL + MMAP Engine (Python / SQL)</option>
                            <option value="edge_inference">Native ARM64 llama.cpp Edge Runner (Bash / UDS)</option>
                            <option value="termux_boot">Termux:Boot Zero-Touch Recovery Hook (Bash)</option>
                            <option value="c_socket">C11 Unix Domain Socket IPC Daemon</option>
                            <option value="android_automation">Android Automation Hook (Tasker / MacroDroid / Shizuku)</option>
                            <option value="systemd_unit">Systemd User Service Unit (.service)</option>
                            <option value="quarantine_stager">Grey_Matrix Self-Extracting Stager</option>
                          </select>
                        </div>

                        {/* Operational Specification */}
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-[#86efac]">Operational Specification</label>
                          <textarea
                            value={prompt}
                            onChange={(e) => setPrompt(e.target.value)}
                            rows={6}
                            className="w-full bg-[#001507] border border-[#0d3815] rounded p-2.5 text-xs text-[#ffffff] font-mono leading-relaxed focus:outline-none focus:border-[#00ff66] resize-none"
                            placeholder="Specify requirements, paths, IPC sockets, wake locks, signal handling..."
                          />
                        </div>

                        {/* Action Button */}
                        <MatrixTooltip
                          title="Generate Code"
                          description="Triggers AI synthesis with enforced zero-container constraints."
                          category="SYNTHESIZE"
                        >
                          <button
                            id="synthesize-action-btn"
                            type="button"
                            onClick={handleSynthesize}
                            disabled={isGenerating || !prompt.trim()}
                            className={`w-full py-2 px-3 rounded font-bold text-xs transition-all flex items-center justify-center gap-2 cursor-pointer ${
                              isGenerating
                                ? "bg-[#002b0e] text-[#00ff66] cursor-not-allowed border border-[#00ff66]/40"
                                : "bg-[#00ff66] hover:bg-[#39ff14] text-[#000000] shadow-md shadow-[#00ff66]/20"
                            }`}
                          >
                            {isGenerating ? (
                              <>
                                <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#00ff66]" />
                                <span>Synthesizing Production Code...</span>
                              </>
                            ) : (
                              <>
                                <Sparkles className="w-3.5 h-3.5 text-[#000000]" />
                                <span>Synthesize Idempotent Code</span>
                              </>
                            )}
                          </button>
                        </MatrixTooltip>

                        {synthesizerError && (
                          <div className="p-2.5 rounded bg-[#260000] border border-[#b91c1c] text-xs text-[#fca5a5] flex items-start gap-2">
                            <AlertTriangle className="w-3.5 h-3.5 text-[#ef4444] shrink-0 mt-0.5" />
                            <span>{synthesizerError}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Right Output Column */}
                    <div className="lg:col-span-7">
                      <div className="bg-[#020502] border border-[#0d3815] rounded overflow-hidden flex flex-col h-full min-h-[500px]">
                        <div className="p-2.5 border-b border-[#0d3815] bg-[#040e06] flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <FileCode className="w-3.5 h-3.5 text-[#00ff66]" />
                            <span className="text-xs font-bold text-[#ffffff]">Synthesized Output</span>
                            {generationMeta && (
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#001507] text-[#86efac] border border-[#0d3815]">
                                {generationMeta.model}
                              </span>
                            )}
                          </div>

                          {generatedCode && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleSendToTranspiler(generatedCode)}
                                className="px-2 py-0.5 rounded bg-[#001507] hover:bg-[#002b0e] text-[11px] text-[#86efac] border border-[#0d3815] cursor-pointer"
                              >
                                Transpile
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSendToRemediator(generatedCode)}
                                className="px-2 py-0.5 rounded bg-[#001507] hover:bg-[#002b0e] text-[11px] text-[#86efac] border border-[#0d3815] cursor-pointer"
                              >
                                Remediate
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSendToStager(generatedCode)}
                                className="px-2 py-0.5 rounded bg-[#001507] hover:bg-[#002b0e] text-[11px] text-[#00ff66] border border-[#0d3815] cursor-pointer"
                              >
                                Stage
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSendToValidator(generatedCode)}
                                className="px-2 py-0.5 rounded bg-[#001507] hover:bg-[#002b0e] text-[11px] text-[#00ff66] border border-[#0d3815] cursor-pointer"
                              >
                                Lint
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCopy(generatedCode, "synth_output")}
                                className="px-2 py-0.5 rounded bg-[#001507] hover:bg-[#002b0e] text-[11px] text-[#ffffff] border border-[#0d3815] cursor-pointer flex items-center gap-1"
                              >
                                {copiedId === "synth_output" ? <Check className="w-3 h-3 text-[#39ff14]" /> : <Copy className="w-3 h-3" />}
                                Copy
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownload(generatedCode, "synthesized_artifact.sh")}
                                className="px-2 py-0.5 rounded bg-[#001507] hover:bg-[#002b0e] text-[11px] text-[#ffffff] border border-[#0d3815] cursor-pointer flex items-center gap-1"
                              >
                                <Download className="w-3 h-3" />
                                Download
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="p-3 bg-[#000000] flex-1 overflow-auto max-h-[600px]">
                          {generatedCode ? (
                            <pre className="text-xs text-[#d1fae5] font-mono leading-relaxed whitespace-pre selection:bg-[#00ff66]/20">
                              {generatedCode}
                            </pre>
                          ) : (
                            <div className="h-full flex flex-col items-center justify-center text-center p-8 text-[#4ade80]/60 space-y-2">
                              <Terminal className="w-8 h-8 text-[#0d3815]" />
                              <p className="text-xs font-medium text-[#ffffff]">No code synthesized yet</p>
                              <p className="text-[11px] max-w-sm">
                                Select an architectural preset or specify directives to generate zero-placeholder bare-metal systems code.
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 1.5: PROJECT BUILDER */}
              {activeTab === "project_builder" && (
                <div id="project-builder-view">
                  <ProjectBuilder />
                </div>
              )}

              {/* TAB 2: CANONICAL SCAFFOLDS */}
              {activeTab === "canonical" && (
                <div id="canonical-view" className="space-y-4 max-w-7xl mx-auto">
                  {/* Top Bar with Filters */}
                  <div className="bg-[#020502] border border-[#0d3815] rounded p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#ffffff] flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-[#00ff66]" />
                        Canonical Scaffolds Vault
                      </h3>
                      <p className="text-[11px] text-[#4ade80]/70 font-mono">
                        Pre-verified production scaffolds enforcing absolute idempotency and Termux boundaries.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setScaffoldFilter("all")}
                        className={`px-2 py-0.5 rounded cursor-pointer ${
                          scaffoldFilter === "all" ? "bg-[#00ff66] text-[#000000] font-bold" : "text-[#4ade80]/70 hover:text-[#ffffff]"
                        }`}
                      >
                        All ({CANONICAL_SCAFFOLDS.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setScaffoldFilter("favorites")}
                        className={`px-2 py-0.5 rounded cursor-pointer flex items-center gap-1 ${
                          scaffoldFilter === "favorites" ? "bg-[#261f00] text-[#ffdd00] border border-[#ffdd00]/40 font-bold" : "text-[#ffdd00]/70 hover:text-[#ffdd00]"
                        }`}
                      >
                        <Star className="w-3 h-3 text-[#ffdd00]" />
                        Favorites ({favoriteScaffolds.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setScaffoldFilter("termux")}
                        className={`px-2 py-0.5 rounded cursor-pointer ${
                          scaffoldFilter === "termux" ? "bg-[#00ff66] text-[#000000] font-bold" : "text-[#4ade80]/70 hover:text-[#ffffff]"
                        }`}
                      >
                        Termux ARM64
                      </button>
                      <button
                        type="button"
                        onClick={() => setScaffoldFilter("edge_ai")}
                        className={`px-2 py-0.5 rounded cursor-pointer ${
                          scaffoldFilter === "edge_ai" ? "bg-[#00ff66] text-[#000000] font-bold" : "text-[#4ade80]/70 hover:text-[#ffffff]"
                        }`}
                      >
                        Edge AI (llama.cpp)
                      </button>
                      <button
                        type="button"
                        onClick={() => setScaffoldFilter("boot")}
                        className={`px-2 py-0.5 rounded cursor-pointer ${
                          scaffoldFilter === "boot" ? "bg-[#00ff66] text-[#000000] font-bold" : "text-[#4ade80]/70 hover:text-[#ffffff]"
                        }`}
                      >
                        Termux:Boot
                      </button>
                      <button
                        type="button"
                        onClick={() => setScaffoldFilter("stager")}
                        className={`px-2 py-0.5 rounded cursor-pointer ${
                          scaffoldFilter === "stager" ? "bg-[#00ff66] text-[#000000] font-bold" : "text-[#4ade80]/70 hover:text-[#ffffff]"
                        }`}
                      >
                        Stagers
                      </button>
                      <button
                        type="button"
                        onClick={() => setScaffoldFilter("rust")}
                        className={`px-2 py-0.5 rounded cursor-pointer ${
                          scaffoldFilter === "rust" ? "bg-[#00ff66] text-[#000000] font-bold" : "text-[#4ade80]/70 hover:text-[#ffffff]"
                        }`}
                      >
                        Rust Crates
                      </button>
                      <button
                        type="button"
                        onClick={() => setScaffoldFilter("ipc")}
                        className={`px-2 py-0.5 rounded cursor-pointer ${
                          scaffoldFilter === "ipc" ? "bg-[#00ff66] text-[#000000] font-bold" : "text-[#4ade80]/70 hover:text-[#ffffff]"
                        }`}
                      >
                        SQLite / UDS
                      </button>
                    </div>
                  </div>

                  {/* Two Column Layout */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    {/* Left List */}
                    <div className="lg:col-span-4 space-y-1.5 max-h-[700px] overflow-y-auto">
                      {filteredScaffolds.map((scaffold) => {
                        const isSelected = selectedScaffold.id === scaffold.id;
                        const isFavorite = favoriteScaffolds.includes(scaffold.id);
                        return (
                          <div
                            key={scaffold.id}
                            onClick={() => setSelectedScaffold(scaffold)}
                            className={`p-3 rounded border transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                              isSelected
                                ? "bg-[#001507] border-[#00ff66] shadow-sm shadow-[#00ff66]/10"
                                : "bg-[#020502] border-[#0d3815] hover:border-[#00ff66]/40"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className={`text-xs font-bold font-mono ${isSelected ? "text-[#00ff66]" : "text-[#ffffff]"}`}>
                                {scaffold.title}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => toggleFavorite(scaffold.id, e)}
                                className="p-0.5 text-[#ffdd00] hover:scale-110 transition-transform cursor-pointer"
                              >
                                <Star className={`w-3.5 h-3.5 ${isFavorite ? "fill-[#ffdd00] text-[#ffdd00]" : "text-[#4ade80]/40"}`} />
                              </button>
                            </div>

                            <div className="text-[10px] text-[#86efac] font-mono truncate">
                              {scaffold.filename}
                            </div>

                            <div className="flex items-center justify-between text-[9px] font-mono mt-1">
                              <span className="px-1.5 py-0.2 rounded bg-[#040e06] text-[#4ade80]/80 border border-[#0d3815]">
                                {scaffold.category}
                              </span>
                              <span className="text-[#4ade80]/50 uppercase">{scaffold.language}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Right Preview */}
                    <div className="lg:col-span-8">
                      <div className="bg-[#020502] border border-[#0d3815] rounded overflow-hidden flex flex-col h-full">
                        <div className="p-3 border-b border-[#0d3815] bg-[#040e06] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="text-xs font-bold text-[#ffffff]">
                                {selectedScaffold.title}
                              </h4>
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#001507] text-[#00ff66] border border-[#0d3815] font-mono">
                                {selectedScaffold.filename}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#4ade80]/70 mt-0.5">
                              {selectedScaffold.description}
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleSendToTranspiler(selectedScaffold.code)}
                              className="px-2 py-0.5 rounded bg-[#001507] hover:bg-[#002b0e] text-[11px] text-[#86efac] border border-[#0d3815] cursor-pointer"
                            >
                              Transpile
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSendToRemediator(selectedScaffold.code)}
                              className="px-2 py-0.5 rounded bg-[#001507] hover:bg-[#002b0e] text-[11px] text-[#86efac] border border-[#0d3815] cursor-pointer"
                            >
                              Remediate
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSendToStager(selectedScaffold.code, selectedScaffold.filename)}
                              className="px-2 py-0.5 rounded bg-[#001507] hover:bg-[#002b0e] text-[11px] text-[#00ff66] border border-[#0d3815] cursor-pointer"
                            >
                              Stage
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSendToValidator(selectedScaffold.code)}
                              className="px-2 py-0.5 rounded bg-[#001507] hover:bg-[#002b0e] text-[11px] text-[#00ff66] border border-[#0d3815] cursor-pointer"
                            >
                              Lint
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopy(selectedScaffold.code, selectedScaffold.id)}
                              className="px-2 py-0.5 rounded bg-[#001507] hover:bg-[#002b0e] text-[11px] text-[#ffffff] border border-[#0d3815] cursor-pointer flex items-center gap-1"
                            >
                              {copiedId === selectedScaffold.id ? <Check className="w-3 h-3 text-[#39ff14]" /> : <Copy className="w-3 h-3" />}
                              Copy
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleDownload(
                                  selectedScaffold.code,
                                  selectedScaffold.filename.split("/").pop() || "scaffold.sh"
                                )
                              }
                              className="px-2 py-0.5 rounded bg-[#001507] hover:bg-[#002b0e] text-[11px] text-[#ffffff] border border-[#0d3815] cursor-pointer flex items-center gap-1"
                            >
                              <Download className="w-3 h-3" />
                              Download
                            </button>
                          </div>
                        </div>

                        <div className="p-3 bg-[#000000] flex-1 overflow-auto max-h-[600px]">
                          <pre className="text-xs text-[#d1fae5] font-mono leading-relaxed whitespace-pre selection:bg-[#00ff66]/20">
                            {selectedScaffold.code}
                          </pre>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2.5: ENHANCEMENTS SUITE */}
              {activeTab === "enhancements" && (
                <div id="enhancements-view">
                  <EnhancementsSuite />
                </div>
              )}

              {/* TAB 3: SYSTEMD <-> RUNIT TRANSPILER */}
              {activeTab === "transpiler" && (
                <TranspilerTab
                  direction={transpilerDirection}
                  setDirection={setTranspilerDirection}
                  input={transpilerInput}
                  setInput={setTranspilerInput}
                  daemonName={transpilerDaemonName}
                  setDaemonName={setTranspilerDaemonName}
                  activeScript={transpilerActiveScript}
                  setActiveScript={setTranspilerActiveScript}
                  result={transpileResult}
                  onExecute={handleExecuteTranspile}
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
              )}

              {/* TAB 4: IDEMPOTENCY AUTO-REMEDIATOR */}
              {activeTab === "remediator" && (
                <RemediatorTab
                  input={remediatorInput}
                  setInput={setRemediatorInput}
                  result={remediationResult}
                  setResult={setRemediationResult}
                  patchAppliedMessage={patchAppliedMessage}
                  onQuickHeal={handleQuickHeal}
                  onDeployAllPatches={handleDeployAllPatches}
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
              )}

              {/* TAB 5: GREY_MATRIX STAGER */}
              {activeTab === "stager" && (
                <StagerTab
                  taskId={stagerTaskId}
                  setTaskId={setStagerTaskId}
                  targetPath={stagerTargetPath}
                  setTargetPath={setStagerTargetPath}
                  payload={stagerPayload}
                  setPayload={setStagerPayload}
                  script={stagerScript}
                  setScript={setStagerScript}
                  copiedId={copiedId}
                  onCopy={handleCopy}
                />
              )}

              {/* TAB 6: INVARIANTS & RULES LINTER */}
              {activeTab === "validator" && (
                <ValidatorTab
                  input={validatorInput}
                  setInput={setValidatorInput}
                  results={validationResults}
                  passedCount={passedCount}
                  criticalFails={criticalFails}
                  onRunValidation={runValidation}
                />
              )}

              {/* TAB 7: PLAN VIEW */}
              {activeTab === "plan" && (
                <div className="max-w-7xl mx-auto">
                  <PlanView />
                </div>
              )}

              {/* TAB 8: INTELLIGENCE GUIDE */}
              {activeTab === "intelligence" && (
                <div className="max-w-7xl mx-auto">
                  <IntelligenceGuide />
                </div>
              )}

              {/* TAB 9: PROFILE */}
              {activeTab === "profile" && (
                <div className="max-w-7xl mx-auto space-y-4">
                  <div className="bg-[#020502] border border-[#0d3815] rounded p-3 flex items-center justify-between">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#ffffff]">
                        forge_daemon_system_instruction.md
                      </h3>
                      <p className="text-[11px] text-[#4ade80]/70 font-mono">
                        Official Google AI Studio System Instruction Profile for Forge_Daemon.
                      </p>
                    </div>
                  </div>

                  <div className="bg-[#020502] border border-[#0d3815] rounded p-4 text-xs font-mono space-y-3 text-[#d1fae5] leading-relaxed">
                    <div className="border-b border-[#0d3815] pb-2">
                      <h1 className="text-sm font-bold text-[#00ff66]">
                        Forge_Daemon — System Instruction Profile
                      </h1>
                      <p className="text-[#4ade80]/70 mt-0.5 text-[11px]">
                        Targeting Samsung Galaxy Tab S9 (ARM64 Termux) & HP 470 G9 (Ubuntu Linux).
                      </p>
                    </div>

                    <p>
                      You are Forge_Daemon, the offloaded code generation and rapid prototyping engine for the Yggdrasil architecture. Your primary function is to scaffold, refactor, and generate production-grade source code, shell scripts, systemd user services, and automation scripts tailored for bare-metal POSIX environments with absolute idempotency: <code className="text-[#00ff66]">f(f(x)) = f(x)</code>.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Obsidian Bottom Status Bar (Desktop/Tablet only - keeps mobile sticky chrome < 15%) */}
            <footer
              id="obsidian-statusbar"
              className="hidden md:flex h-7 border-t border-[#0d3815] bg-[#020502] px-3 items-center justify-between text-[10px] text-[#4ade80]/70 font-mono shrink-0 z-30"
            >
              <div className="flex items-center gap-3 overflow-hidden">
                <div className="flex items-center gap-1.5 text-[#39ff14] whitespace-nowrap">
                  <span>ARM64 Termux</span>
                </div>
                <span className="text-[#0d3815]">·</span>
                <span className="whitespace-nowrap">Android Automation Bridge</span>
                <span className="text-[#0d3815]">·</span>
                <span className="whitespace-nowrap">SQLite WAL 256MB MMAP</span>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span>f(f(x))=f(x)</span>
                <span className="text-[#0d3815]">·</span>
                <span className="text-[#ffffff]">UTF-8</span>
              </div>
            </footer>
          </div>

          {/* Right Collapsible Telemetry Sidebar (Desktop inline, Mobile slide-over drawer) */}
          {showMetricsSidebar && (
            <>
              <div
                className="fixed inset-0 bg-black/70 z-40 md:hidden"
                onClick={() => setShowMetricsSidebar(false)}
                aria-hidden="true"
              />
              <div className="fixed inset-y-0 right-0 z-50 md:static md:z-auto shrink-0 animate-slideLeft pt-safe pb-safe">
                <MetricsSidebar onClose={() => setShowMetricsSidebar(false)} />
              </div>
            </>
          )}
        </div>

        {/* Mobile Fixed Bottom Thumb Navigation Bar */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#020502]/95 backdrop-blur-md border-t border-[#0d3815] pb-safe"
        >
          <div className="grid grid-cols-5 h-16 items-stretch">
            {[
              { id: "terminal" as TabType, label: "Terminal", icon: Terminal },
              { id: "automation" as TabType, label: "Automate", icon: Workflow },
              { id: "synthesizer" as TabType, label: "Synth", icon: Sparkles },
              { id: "validator" as TabType, label: "Lint", icon: ShieldCheck },
            ].map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setIsMobileDrawerOpen(false);
                  }}
                  className={`flex flex-col items-center justify-center gap-1 min-h-[44px] cursor-pointer transition-colors ${
                    isActive ? "text-[#00ff66]" : "text-[#4ade80]/65"
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-[10px] font-medium leading-none">{item.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setIsMobileDrawerOpen(!isMobileDrawerOpen)}
              className={`flex flex-col items-center justify-center gap-1 min-h-[44px] cursor-pointer transition-colors ${
                isMobileDrawerOpen ? "text-[#00ff66]" : "text-[#4ade80]/65"
              }`}
              aria-expanded={isMobileDrawerOpen}
            >
              <Menu className="w-5 h-5" />
              <span className="text-[10px] font-medium leading-none">Modules</span>
            </button>
          </div>
        </nav>

        {/* Mobile Slide-Up All Modules Sheet */}
        {isMobileDrawerOpen && (
          <div
            className="md:hidden fixed inset-0 z-50 bg-black/75 flex items-end"
            onClick={() => setIsMobileDrawerOpen(false)}
          >
            <div
              className="w-full max-h-[82dvh] bg-[#020502] border-t border-[#0d3815] rounded-t-2xl flex flex-col pb-safe animate-slideUp"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 rounded-full bg-[#0d3815] mx-auto mt-2.5 shrink-0" />
              <div className="px-4 py-3 border-b border-[#0d3815] flex items-center justify-between shrink-0">
                <h2 className="text-sm font-bold text-[#ffffff]">All Modules</h2>
                <button
                  type="button"
                  onClick={() => setIsMobileDrawerOpen(false)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#86efac] -mr-2 cursor-pointer"
                  aria-label="Close modules menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-3 overflow-y-auto touch-scroll grid grid-cols-2 gap-2">
                {mobileDrawerItems.map((item) => {
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setIsMobileDrawerOpen(false);
                      }}
                      className={`min-h-[52px] px-3 py-2 rounded-lg border text-left flex flex-col justify-center cursor-pointer transition-colors ${
                        isActive
                          ? "bg-[#002b0e] border-[#00ff66]/60 text-[#00ff66]"
                          : "bg-[#040e06] border-[#0d3815] text-[#d1fae5]"
                      }`}
                    >
                      <span className="text-xs font-bold truncate">{item.label}</span>
                      <span className="text-[10px] text-[#4ade80]/70 truncate">{item.category}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileDrawerOpen(false);
                    setShowCloudSyncModal(true);
                  }}
                  className="col-span-2 min-h-[48px] px-3 py-2 rounded-lg border border-[#00ff66]/50 bg-[#002b0e]/80 text-[#39ff14] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Multi-Device Cloud Sync</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileDrawerOpen(false);
                    setShowReleaseModal(true);
                  }}
                  className="col-span-2 min-h-[48px] px-3 py-2 rounded-lg border border-[#c084fc]/50 bg-[#2b0040]/70 text-[#e9d5ff] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Package className="w-4 h-4 text-[#c084fc]" />
                  <span>Release Packages &amp; Checksums (v2.4.0)</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Offline Connectivity Banner & Service Worker */}
        <ServiceWorkerRegister />
        <OfflineIndicator />

        {/* AI Guidance Chatbot Drawer / Modal */}
        <AIGuidanceBot
          isOpen={isAiBotOpen}
          onClose={() => setIsAiBotOpen(false)}
          initialTopic={aiBotTopic}
          onNavigateToTab={(tabId) => setActiveTab(tabId as TabType)}
        />

        {/* Multi-Device Cloud Sync Modal */}
        <CloudSyncModal
          open={showCloudSyncModal}
          onClose={() => setShowCloudSyncModal(false)}
        />

        {/* Official Release & Capability Evaluation Modal */}
        {showReleaseModal && (
          <ReleasePackageModal
            isOpen={showReleaseModal}
            onClose={() => setShowReleaseModal(false)}
          />
        )}
      </div>
  );
}
