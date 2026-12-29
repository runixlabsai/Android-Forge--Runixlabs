"use client";

import React, { useState, useMemo, useEffect, useCallback, useSyncExternalStore } from "react";
import {
  Workflow,
  Copy,
  Check,
  Download,
  Play,
  RefreshCw,
  Smartphone,
  Terminal,
  Link2,
  ShieldCheck,
  AlertTriangle,
  FileJson,
  Code2,
  History,
  Server,
  Trash2,
  Plus,
  CloudOff,
  Battery,
  Thermometer,
  Lock,
  Wifi,
} from "lucide-react";
import {
  AUTOMATION_ACTIONS,
  DEEP_LINK_TABS,
  POSIX_EXIT_CODES,
  type AutomationAction,
  type AutomationFrameworkId,
  type ExportFormatId,
  buildAdbBroadcastCommand,
  buildAdbStartCommand,
  buildAndroidIntentUri,
  buildDeepLinkUrl,
  generateAdbHarnessScript,
  generateDeviceProbeScript,
  generateMacroDroidJson,
  generateOpenApiSpec,
  generateShizukuBridgeScript,
  generateTaskerProjectXml,
  generateTermuxAgentScript,
  generateTermuxTaskerScript,
  generateTermuxWidgetScript,
} from "@/lib/android-automation";
import {
  enqueueOfflineDispatch,
  flushOfflineQueue,
  listOfflineDispatches,
} from "@/lib/offline-queue";
import { useOnlineStatus } from "@/hooks/use-pwa-install";
import { DeviceCalibrationPanel } from "./device-calibration-panel";
import { TailscaleMeshPanel } from "./tailscale-mesh-panel";
import { McpServerPanel } from "./mcp-server-panel";
import { OperationsHubPanel } from "./operations-hub-panel";
import type { TelemetrySample } from "@/lib/automation-types";

function NodeSparkline({
  samples,
  field,
  stroke,
  label,
}: {
  samples?: TelemetrySample[];
  field: "thermalC" | "batteryPercent";
  stroke: string;
  label: string;
}) {
  const values = (samples || [])
    .map((s) => s[field])
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min);
  const w = 96;
  const h = 22;
  const pts = values
    .map((v, idx) => {
      const x = (idx / (values.length - 1)) * w;
      const y = h - 2 - ((v - min) / span) * (h - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <div className="flex items-center justify-between gap-2 text-[10px] text-[#4ade80]/70">
      <span>{label}</span>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-label={`${label} trend`} className="overflow-visible">
        <polyline fill="none" stroke={stroke} strokeWidth="1.5" points={pts} />
      </svg>
    </div>
  );
}

interface DispatchResult {
  ok: boolean;
  action?: string;
  status: string;
  exitCode: number;
  idempotencyKey?: string;
  deduplicated?: boolean;
  source?: string;
  digest?: string;
  timestamp?: string;
  summary: string;
  callbackStatus?: "sent" | "skipped" | "blocked" | "failed";
  taskerVars?: Record<string, string | number | boolean>;
  result?: Record<string, unknown>;
}

interface BridgeMeta {
  authMode?: "open_preview" | "bearer_enforced" | "hmac_enforced";
  storageMode?: "persistent_file" | "memory";
  ledgerEntries?: number;
  historyCount?: number;
  nodesCount?: number;
  maxPayloadBytes?: number;
}

interface FleetNode {
  id: string;
  name: string;
  platform: "termux_arm64" | "android_adb" | "ubuntu_x86_64" | "other";
  arch: string;
  batteryPercent: number | null;
  thermalC: number | null;
  wakeLock: boolean | null;
  wireguardHandshakeSec: number | null;
  tailscaleIp?: string | null;
  tailscaleHostname?: string | null;
  tailnetOnline?: boolean | null;
  telemetrySamples?: TelemetrySample[];
  lastSource: string;
  lastSeen: string;
}

interface FrameworkMeta {
  id: AutomationFrameworkId;
  label: string;
  shortLabel: string;
  format: ExportFormatId;
  filename: string;
  installHint: string;
  variants?: Array<{ id: ExportFormatId; label: string; filename: string }>;
}

const FRAMEWORKS: FrameworkMeta[] = [
  {
    id: "tasker",
    label: "Tasker",
    shortLabel: "Tasker",
    format: "tasker_xml",
    filename: "RunixForge_Automation.prj.xml",
    installHint:
      "Import into Tasker via long-tap on Home icon → Import Project, then trigger RunixForge_HealthProbe from any profile or Quick Setting tile.",
  },
  {
    id: "macrodroid",
    label: "MacroDroid",
    shortLabel: "MacroDroid",
    format: "macrodroid_json",
    filename: "RunixForge_MacroDroid.json",
    installHint:
      "Import the HTTP Request blueprint in MacroDroid and map %http_response_code and %http_data into your action chain or notification.",
  },
  {
    id: "termux_tasker",
    label: "Termux:Tasker, Widget & Agent",
    shortLabel: "Termux",
    format: "termux_tasker_sh",
    filename: "runix_forge_dispatch.sh",
    variants: [
      { id: "termux_tasker_sh", label: "Tasker", filename: "runix_forge_dispatch.sh" },
      { id: "termux_widget_sh", label: "Widget", filename: "Runix_Forge_Console.sh" },
      { id: "termux_agent_sh", label: "Agent", filename: "runix_termux_agent.sh" },
      { id: "device_probe_sh", label: "Probe", filename: "runix_device_probe.sh" },
    ],
    installHint:
      "Save to ~/.termux/tasker/ (chmod +x) for Termux:Tasker, ~/.shortcuts/ for Termux:Widget, or run runix_termux_agent.sh via runit/cron to send fleet heartbeats.",
  },
  {
    id: "adb",
    label: "ADB & UI Automator",
    shortLabel: "ADB",
    format: "adb_harness_sh",
    filename: "runix_adb_harness.sh",
    installHint:
      "Run from a host machine or CI runner with USB or Wireless ADB connected to collect device props, dispatch a probe, and launch Runix Forge.",
  },
  {
    id: "shizuku",
    label: "Shizuku (rish)",
    shortLabel: "Shizuku",
    format: "shizuku_bridge_sh",
    filename: "runix_shizuku_bridge.sh",
    installHint:
      "Requires Shizuku active and rish/rish_shizuku.dex in PATH. Reads thermal and build props without root and dispatches idempotently.",
  },
  {
    id: "webhook",
    label: "REST / OpenAPI",
    shortLabel: "OpenAPI",
    format: "openapi_json",
    filename: "runix-forge-automation-openapi.json",
    installHint:
      "Import the OpenAPI 3.1 contract into Home Assistant, n8n, Shortcuts, or custom Android Kotlin WorkManager clients.",
  },
];

interface AndroidAutomationHubProps {
  onNavigateToTab?: (tabId: string) => void;
  initialAction?: string;
}

export function AndroidAutomationHub({
  onNavigateToTab,
  initialAction,
}: AndroidAutomationHubProps) {
  const isOnline = useOnlineStatus();
  const baseUrl = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "http://127.0.0.1:3000"
  );
  const [hubView, setHubView] = useState<"bridge" | "tailscale" | "mcp" | "calibration" | "ops">(
    initialAction === "calibrate_device" ? "calibration" : "bridge"
  );
  const [framework, setFramework] = useState<AutomationFrameworkId>("tasker");
  const [termuxVariant, setTermuxVariant] = useState<ExportFormatId>("termux_tasker_sh");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [bridgeMeta, setBridgeMeta] = useState<BridgeMeta | null>(null);
  const [queuedCount, setQueuedCount] = useState<number>(0);
  const [queueNotice, setQueueNotice] = useState<string | null>(null);
  const [isFlushing, setIsFlushing] = useState<boolean>(false);

  const [historyItems, setHistoryItems] = useState<DispatchResult[]>([]);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(false);

  const [fleetNodes, setFleetNodes] = useState<FleetNode[]>([]);
  const [loadingNodes, setLoadingNodes] = useState<boolean>(false);
  const [showAddNode, setShowAddNode] = useState<boolean>(false);
  const [nodeForm, setNodeForm] = useState({
    id: "",
    name: "",
    platform: "termux_arm64" as FleetNode["platform"],
    arch: "aarch64",
    batteryPercent: "92",
    thermalC: "38.5",
    wakeLock: true,
    wireguardHandshakeSec: "14",
  });
  const [nodeError, setNodeError] = useState<string | null>(null);

  const matchedInitial = AUTOMATION_ACTIONS.find((a) => a.id === initialAction);
  const [selectedAction, setSelectedAction] = useState<AutomationAction>(
    matchedInitial ? matchedInitial.id : "health_probe"
  );
  const [idempotencyKey, setIdempotencyKey] = useState<string>("android_probe_001");
  const [callbackUrl, setCallbackUrl] = useState<string>("");
  const [payloadText, setPayloadText] = useState<string>(() =>
    JSON.stringify((matchedInitial ?? AUTOMATION_ACTIONS[0]).defaultPayload, null, 2)
  );
  const [isDispatching, setIsDispatching] = useState<boolean>(false);
  const [dispatchResult, setDispatchResult] = useState<DispatchResult | null>(null);
  const [dispatchHttpStatus, setDispatchHttpStatus] = useState<number | null>(null);
  const [dispatchError, setDispatchError] = useState<string | null>(null);

  const [intentTab, setIntentTab] = useState<string>("automation");
  const [intentPackage, setIntentPackage] = useState<string>("com.android.chrome");
  const [broadcastAction, setBroadcastAction] = useState<string>(
    "com.runixforge.action.DISPATCH"
  );

  const refreshBridgeData = useCallback(async () => {
    try {
      const [metaRes, histRes, nodesRes, queued] = await Promise.all([
        fetch("/api/automation/dispatch", { cache: "no-store" }),
        fetch("/api/automation/dispatch?history=1&limit=20", { cache: "no-store" }),
        fetch("/api/automation/nodes", { cache: "no-store" }),
        listOfflineDispatches(),
      ]);

      if (metaRes.ok) {
        setBridgeMeta((await metaRes.json()) as BridgeMeta);
      }
      if (histRes.ok) {
        const histData = (await histRes.json()) as { history?: DispatchResult[] };
        setHistoryItems(Array.isArray(histData.history) ? histData.history : []);
      }
      if (nodesRes.ok) {
        const nodesData = (await nodesRes.json()) as { nodes?: FleetNode[] };
        setFleetNodes(Array.isArray(nodesData.nodes) ? nodesData.nodes : []);
      }
      setQueuedCount(queued.length);
    } catch {
      const queued = await listOfflineDispatches();
      setQueuedCount(queued.length);
    }
  }, []);

  const refreshHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await fetch("/api/automation/dispatch?history=1&limit=20", {
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as { history?: DispatchResult[] };
        setHistoryItems(Array.isArray(data.history) ? data.history : []);
      }
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  const refreshNodes = useCallback(async () => {
    setLoadingNodes(true);
    try {
      const res = await fetch("/api/automation/nodes", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { nodes?: FleetNode[] };
        setFleetNodes(Array.isArray(data.nodes) ? data.nodes : []);
      }
    } finally {
      setLoadingNodes(false);
    }
  }, []);

  const handleFlushQueue = useCallback(async () => {
    setIsFlushing(true);
    setQueueNotice(null);
    try {
      const outcome = await flushOfflineQueue();
      setQueuedCount(outcome.remaining);
      if (outcome.sent > 0 || outcome.failed > 0) {
        setQueueNotice(
          `Synced ${outcome.sent} queued dispatch(es)${outcome.failed > 0 ? `, ${outcome.failed} still pending` : ""}.`
        );
      }
      await refreshBridgeData();
    } finally {
      setIsFlushing(false);
    }
  }, [refreshBridgeData]);

  useEffect(() => {
    let active = true;
    const loadInitial = async () => {
      if (!active) return;
      await refreshBridgeData();
    };
    void loadInitial();

    const onOnline = async () => {
      const items = await listOfflineDispatches();
      if (items.length > 0 && active) {
        await handleFlushQueue();
      }
    };
    const interval = setInterval(() => {
      if (!active) return;
      if (document.visibilityState !== "visible") return;
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      void refreshBridgeData();
    }, 30_000);
    window.addEventListener("online", onOnline);
    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener("online", onOnline);
    };
  }, [refreshBridgeData, handleFlushQueue]);

  const currentFramework = FRAMEWORKS.find((f) => f.id === framework) || FRAMEWORKS[0];
  const activeVariant = currentFramework.variants?.find((v) => v.id === termuxVariant);
  const activeFormat: ExportFormatId = activeVariant ? activeVariant.id : currentFramework.format;
  const activeFilename = activeVariant ? activeVariant.filename : currentFramework.filename;

  const activeBlueprint = useMemo(() => {
    const fw = FRAMEWORKS.find((f) => f.id === framework) || FRAMEWORKS[0];
    const variant = fw.variants?.find((v) => v.id === termuxVariant);
    const fmt: ExportFormatId = variant ? variant.id : fw.format;
    switch (fmt) {
      case "tasker_xml":
        return generateTaskerProjectXml(baseUrl);
      case "macrodroid_json":
        return generateMacroDroidJson(baseUrl);
      case "termux_tasker_sh":
        return generateTermuxTaskerScript(baseUrl);
      case "termux_widget_sh":
        return generateTermuxWidgetScript(baseUrl);
      case "termux_agent_sh":
        return generateTermuxAgentScript(baseUrl);
      case "device_probe_sh":
        return generateDeviceProbeScript(baseUrl);
      case "adb_harness_sh":
        return generateAdbHarnessScript(baseUrl);
      case "shizuku_bridge_sh":
        return generateShizukuBridgeScript(baseUrl);
      case "openapi_json":
        return generateOpenApiSpec(baseUrl);
      default:
        return generateOpenApiSpec(baseUrl);
    }
  }, [framework, termuxVariant, baseUrl]);

  const deepLinkUrl = useMemo(
    () => buildDeepLinkUrl(baseUrl, intentTab, undefined, framework),
    [baseUrl, intentTab, framework]
  );
  const intentUri = useMemo(
    () => buildAndroidIntentUri(baseUrl, intentTab, undefined, intentPackage),
    [baseUrl, intentTab, intentPackage]
  );
  const adbStartCmd = useMemo(
    () => buildAdbStartCommand(baseUrl, intentTab),
    [baseUrl, intentTab]
  );
  const adbBroadcastCmd = useMemo(
    () => buildAdbBroadcastCommand(broadcastAction, selectedAction, idempotencyKey),
    [broadcastAction, selectedAction, idempotencyKey]
  );

  const curlSnippet = useMemo(() => {
    const cleanPayload = payloadText.replace(/\s+/g, " ").trim() || "{}";
    const cbPart = callbackUrl.trim() ? `,"callbackUrl":"${callbackUrl.trim()}"` : "";
    return `curl -sS -X POST "${baseUrl}/api/automation/dispatch" \\\n  -H "Content-Type: application/json" \\\n  -H "X-Runix-Source: ${framework}" \\\n  -d '{"action":"${selectedAction}","idempotencyKey":"${idempotencyKey}","source":"${framework}"${cbPart},"payload":${cleanPayload}}'`;
  }, [baseUrl, framework, selectedAction, idempotencyKey, callbackUrl, payloadText]);

  const handleCopy = (text: string, id: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text);
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleActionSelect = (actionId: AutomationAction) => {
    setSelectedAction(actionId);
    const spec = AUTOMATION_ACTIONS.find((a) => a.id === actionId);
    if (spec) {
      setPayloadText(JSON.stringify(spec.defaultPayload, null, 2));
      setIdempotencyKey(`${actionId}_001`);
    }
    setDispatchError(null);
  };

  const handleDispatch = async () => {
    setIsDispatching(true);
    setDispatchError(null);
    setQueueNotice(null);
    let parsedPayload: Record<string, unknown> = {};

    try {
      const candidate = JSON.parse(payloadText || "{}");
      if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
        throw new Error("Payload must be a JSON object.");
      }
      parsedPayload = candidate as Record<string, unknown>;
    } catch (err) {
      setDispatchError(
        err instanceof Error ? `Invalid JSON payload: ${err.message}` : "Invalid JSON payload."
      );
      setIsDispatching(false);
      return;
    }

    const requestBody = {
      action: selectedAction,
      idempotencyKey: idempotencyKey.trim(),
      source: framework,
      payload: parsedPayload,
      ...(callbackUrl.trim() ? { callbackUrl: callbackUrl.trim() } : {}),
    };

    if (!isOnline) {
      try {
        await enqueueOfflineDispatch(requestBody);
        const queued = await listOfflineDispatches();
        setQueuedCount(queued.length);
        setQueueNotice("Offline — dispatch saved locally and will sync when back online.");
      } catch {
        setDispatchError("Offline and local queue storage is unavailable.");
      } finally {
        setIsDispatching(false);
      }
      return;
    }

    try {
      const res = await fetch("/api/automation/dispatch", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Runix-Source": framework,
          "x-runix-console": "1",
        },
        body: JSON.stringify(requestBody),
      });
      const data = (await res.json()) as DispatchResult;
      setDispatchHttpStatus(res.status);
      setDispatchResult(data);
      await refreshHistory();
    } catch {
      try {
        await enqueueOfflineDispatch(requestBody);
        const queued = await listOfflineDispatches();
        setQueuedCount(queued.length);
        setQueueNotice("Network unreachable — dispatch queued for retry once connected.");
      } catch {
        setDispatchError("Failed to reach automation dispatch endpoint.");
      }
    } finally {
      setIsDispatching(false);
    }
  };

  const handleLoadHistoryItem = (item: DispatchResult) => {
    const matchedAction = AUTOMATION_ACTIONS.find((a) => a.id === item.action);
    if (matchedAction) {
      setSelectedAction(matchedAction.id);
    }
    if (item.idempotencyKey) {
      setIdempotencyKey(item.idempotencyKey);
    }
    setDispatchResult(item);
    setDispatchHttpStatus(item.exitCode === 2 ? 422 : 200);
    setDispatchError(null);
  };

  const handleUpsertNode = async (e: React.FormEvent) => {
    e.preventDefault();
    setNodeError(null);
    const id = nodeForm.id.trim();
    if (!id) {
      setNodeError("Enter an alphanumeric node ID (e.g. pixel-9-pro).");
      return;
    }
    try {
      const res = await fetch("/api/automation/nodes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Runix-Source": "console_ui",
          "x-runix-console": "1",
        },
        body: JSON.stringify({
          id,
          name: nodeForm.name.trim() || id,
          platform: nodeForm.platform,
          arch: nodeForm.arch.trim() || "aarch64",
          batteryPercent: nodeForm.batteryPercent ? Number(nodeForm.batteryPercent) : null,
          thermalC: nodeForm.thermalC ? Number(nodeForm.thermalC) : null,
          wakeLock: nodeForm.wakeLock,
          wireguardHandshakeSec: nodeForm.wireguardHandshakeSec
            ? Number(nodeForm.wireguardHandshakeSec)
            : null,
          source: "console_ui",
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setNodeError(data.error || `HTTP ${res.status}`);
        return;
      }
      setNodeForm({
        id: "",
        name: "",
        platform: "termux_arm64",
        arch: "aarch64",
        batteryPercent: "92",
        thermalC: "38.5",
        wakeLock: true,
        wireguardHandshakeSec: "14",
      });
      setShowAddNode(false);
      await refreshNodes();
    } catch {
      setNodeError("Unable to reach fleet nodes endpoint.");
    }
  };

  const handleDeleteNode = async (id: string) => {
    try {
      const res = await fetch(`/api/automation/nodes?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: { "x-runix-console": "1" },
      });
      if (res.ok) {
        await refreshNodes();
      }
    } catch {
      /* ignore transient delete failure */
    }
  };

  const downloadUrl = `/api/automation/export?format=${activeFormat}&origin=${encodeURIComponent(baseUrl)}`;
  const agentDownloadUrl = `/api/automation/export?format=termux_agent_sh&origin=${encodeURIComponent(baseUrl)}`;

  const authLabel =
    bridgeMeta?.authMode === "hmac_enforced"
      ? "HMAC enforced"
      : bridgeMeta?.authMode === "bearer_enforced"
      ? "Bearer enforced"
      : "Open preview";

  return (
    <div id="android-automation-hub" className="max-w-7xl mx-auto space-y-5 font-mono text-xs">
      <div className="bg-[#020502] border border-[#0d3815] rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <h2 className="text-sm font-bold text-[#ffffff] flex items-center gap-2">
            <Workflow className="w-4 h-4 text-[#00ff66] shrink-0" />
            <span>Android Automation Framework Bridge</span>
          </h2>
          <p className="text-xs text-[#4ade80]/80 leading-relaxed">
            Connect Tasker, MacroDroid, Termux:Tasker, Shizuku, ADB harnesses, and REST
            clients using idempotent webhooks, POSIX exit codes, offline queueing, and fleet
            heartbeats.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 shrink-0 text-[11px] text-[#86efac]">
          <span>{authLabel}</span>
          <span aria-hidden="true" className="text-[#0d3815]">·</span>
          <span>{bridgeMeta?.storageMode === "persistent_file" ? "File store" : "Memory store"}</span>
          <span aria-hidden="true" className="text-[#0d3815]">·</span>
          <span className="tabular-nums">f(f(x))=f(x)</span>
        </div>
      </div>

      {/* Hub View Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: "bridge" as const, label: "Bridge, Queue & Fleet" },
          { id: "ops" as const, label: "Operations & Security" },
          { id: "tailscale" as const, label: "Tailscale Mesh & Alerts" },
          { id: "mcp" as const, label: "MCP Server" },
          { id: "calibration" as const, label: "Hardware Calibration" },
        ].map((view) => (
          <button
            key={view.id}
            type="button"
            onClick={() => setHubView(view.id)}
            className={`min-h-[44px] px-4 rounded-lg border text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              hubView === view.id
                ? "bg-[#00ff66] text-[#000000] border-[#00ff66] font-bold"
                : "bg-[#020502] text-[#86efac] border-[#0d3815] hover:border-[#00ff66]/40"
            }`}
          >
            {view.label}
          </button>
        ))}
      </div>

      {hubView === "calibration" ? (
        <DeviceCalibrationPanel onNodeRegistered={refreshNodes} />
      ) : hubView === "ops" ? (
        <OperationsHubPanel onFleetChanged={refreshNodes} />
      ) : hubView === "tailscale" ? (
        <TailscaleMeshPanel onNodeSynced={refreshNodes} />
      ) : hubView === "mcp" ? (
        <McpServerPanel />
      ) : (
        <>
      {(queuedCount > 0 || queueNotice) && (
        <div className="bg-[#040e06] border border-[#ffdd00]/50 rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#fde68a]">
          <div className="flex items-center gap-2 min-w-0">
            <CloudOff className="w-4 h-4 text-[#ffdd00] shrink-0" />
            <span className="truncate">
              {queueNotice || `${queuedCount} dispatch(es) queued locally for sync.`}
            </span>
          </div>
          {queuedCount > 0 && (
            <button
              type="button"
              onClick={handleFlushQueue}
              disabled={isFlushing || !isOnline}
              className="min-h-[38px] px-3 rounded bg-[#ffdd00] disabled:opacity-50 text-[#000000] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isFlushing ? "animate-spin" : ""}`} />
              <span>Flush Queue ({queuedCount})</span>
            </button>
          )}
        </div>
      )}

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
        {FRAMEWORKS.map((fw) => {
          const active = fw.id === framework;
          return (
            <button
              key={fw.id}
              type="button"
              onClick={() => setFramework(fw.id)}
              className={`min-h-[44px] px-4 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? "bg-[#002b0e] text-[#00ff66] border-[#00ff66]/60 font-bold"
                  : "bg-[#020502] text-[#86efac] border-[#0d3815] hover:border-[#00ff66]/40"
              }`}
            >
              {fw.shortLabel}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <section className="lg:col-span-6 bg-[#020502] border border-[#0d3815] rounded-lg p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 border-b border-[#0d3815] pb-2.5">
            <div className="flex items-center gap-2">
              <Play className="w-4 h-4 text-[#00ff66] shrink-0" />
              <h3 className="text-xs font-bold text-[#ffffff]">Live Webhook Dispatcher</h3>
            </div>
            <span className="text-[11px] text-[#4ade80]/70">Source: {framework}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1.5 block">
              <span className="text-[11px] text-[#86efac] font-medium block">Action</span>
              <select
                value={selectedAction}
                onChange={(e) => handleActionSelect(e.target.value as AutomationAction)}
                className="w-full min-h-[44px] bg-[#001507] border border-[#0d3815] rounded-md px-3 text-xs text-[#ffffff] focus:outline-none focus:border-[#00ff66]"
              >
                {AUTOMATION_ACTIONS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label} ({a.id})
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5 block">
              <span className="text-[11px] text-[#86efac] font-medium block">
                Idempotency Key
              </span>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={idempotencyKey}
                  onChange={(e) => setIdempotencyKey(e.target.value)}
                  placeholder="android_task_001"
                  className="flex-1 min-w-0 min-h-[44px] bg-[#001507] border border-[#0d3815] rounded-md px-3 text-xs text-[#ffffff] focus:outline-none focus:border-[#00ff66]"
                />
                <button
                  type="button"
                  onClick={() =>
                    setIdempotencyKey(`${selectedAction}_${Date.now().toString(36)}`)
                  }
                  aria-label="Generate new idempotency key"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md bg-[#040e06] border border-[#0d3815] text-[#86efac] hover:text-[#00ff66] cursor-pointer shrink-0"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
            </label>
          </div>

          <label className="space-y-1.5 block">
            <span className="text-[11px] text-[#86efac] font-medium block">
              Optional Callback URL (public HTTPS/HTTP only)
            </span>
            <input
              type="url"
              value={callbackUrl}
              onChange={(e) => setCallbackUrl(e.target.value)}
              placeholder="https://hooks.example.com/runix-receipt"
              className="w-full min-h-[44px] bg-[#001507] border border-[#0d3815] rounded-md px-3 text-xs text-[#ffffff] placeholder-[#4ade80]/35 focus:outline-none focus:border-[#00ff66]"
            />
          </label>

          <label className="space-y-1.5 block">
            <span className="text-[11px] text-[#86efac] font-medium block">
              JSON Payload
            </span>
            <textarea
              value={payloadText}
              onChange={(e) => setPayloadText(e.target.value)}
              rows={6}
              className="w-full bg-[#000000] border border-[#0d3815] rounded-md p-3 text-xs text-[#d1fae5] leading-relaxed focus:outline-none focus:border-[#00ff66] select-text resize-y"
            />
          </label>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDispatch}
              disabled={isDispatching}
              className="flex-1 min-w-[160px] min-h-[44px] px-4 rounded-md bg-[#00ff66] hover:bg-[#39ff14] disabled:bg-[#002b0e] disabled:text-[#4ade80] text-[#000000] font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {isDispatching ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Dispatching...</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  <span>{isOnline ? "Run Dispatch" : "Queue Offline"}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleCopy(curlSnippet, "curl")}
              className="min-h-[44px] px-4 rounded-md bg-[#040e06] hover:bg-[#001507] border border-[#0d3815] text-[#d1fae5] text-xs flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              {copiedId === "curl" ? (
                <Check className="w-4 h-4 text-[#39ff14]" />
              ) : (
                <Copy className="w-4 h-4 text-[#86efac]" />
              )}
              <span>{copiedId === "curl" ? "Copied" : "Copy cURL"}</span>
            </button>
          </div>

          {dispatchError && (
            <div className="p-3 rounded-md bg-[#260000] border border-[#b91c1c] text-xs text-[#fca5a5] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-[#ef4444] shrink-0 mt-0.5" />
              <span>{dispatchError}</span>
            </div>
          )}

          {dispatchResult && (
            <div className="space-y-2 border-t border-[#0d3815] pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="flex items-center gap-1.5 text-[#ffffff] font-bold">
                  {dispatchResult.ok ? (
                    <ShieldCheck className="w-4 h-4 text-[#39ff14]" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-[#ef4444]" />
                  )}
                  <span>{dispatchResult.status}</span>
                </span>
                <div className="flex flex-wrap items-center gap-2 text-[#86efac] tabular-nums">
                  <span>HTTP {dispatchHttpStatus}</span>
                  <span aria-hidden="true">·</span>
                  <span>exit {dispatchResult.exitCode}</span>
                  {dispatchResult.deduplicated && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#ffdd00]">deduplicated</span>
                    </>
                  )}
                  {dispatchResult.callbackStatus && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          dispatchResult.callbackStatus === "sent"
                            ? "text-[#39ff14]"
                            : dispatchResult.callbackStatus === "blocked"
                            ? "text-[#ffdd00]"
                            : "text-[#f87171]"
                        }
                      >
                        callback: {dispatchResult.callbackStatus}
                      </span>
                    </>
                  )}
                </div>
              </div>
              <p className="text-xs text-[#d1fae5]">{dispatchResult.summary}</p>
              <pre className="p-3 rounded-md bg-[#000000] border border-[#0d3815] text-[11px] text-[#86efac] overflow-x-auto max-h-56 select-text">
                {JSON.stringify(dispatchResult, null, 2)}
              </pre>
            </div>
          )}
        </section>

        <section className="lg:col-span-6 bg-[#020502] border border-[#0d3815] rounded-lg p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#0d3815] pb-2.5">
            <div className="flex items-center gap-2 min-w-0">
              {framework === "webhook" || framework === "macrodroid" ? (
                <FileJson className="w-4 h-4 text-[#00ff66] shrink-0" />
              ) : (
                <Code2 className="w-4 h-4 text-[#00ff66] shrink-0" />
              )}
              <h3 className="text-xs font-bold text-[#ffffff] truncate">
                {currentFramework.label} Blueprint
              </h3>
            </div>

            {currentFramework.variants && (
              <div className="flex items-center bg-[#001507] border border-[#0d3815] rounded-md p-0.5">
                {currentFramework.variants.map((variant) => (
                  <button
                    key={variant.id}
                    type="button"
                    onClick={() => setTermuxVariant(variant.id)}
                    className={`min-h-[34px] px-2.5 rounded text-[11px] cursor-pointer whitespace-nowrap ${
                      termuxVariant === variant.id
                        ? "bg-[#00ff66] text-[#000000] font-bold"
                        : "text-[#86efac]"
                    }`}
                  >
                    {variant.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <p className="text-xs text-[#4ade80]/80 leading-relaxed">
            {currentFramework.installHint}
          </p>

          <div className="flex flex-wrap gap-2">
            <a
              href={downloadUrl}
              className="flex-1 min-w-[160px] min-h-[44px] px-4 rounded-md bg-[#002b0e] hover:bg-[#003d14] border border-[#00ff66]/50 text-[#00ff66] font-bold text-xs flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Download {activeFilename}</span>
            </a>

            <button
              type="button"
              onClick={() => handleCopy(activeBlueprint, "blueprint")}
              className="min-h-[44px] px-4 rounded-md bg-[#040e06] hover:bg-[#001507] border border-[#0d3815] text-[#d1fae5] text-xs flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              {copiedId === "blueprint" ? (
                <Check className="w-4 h-4 text-[#39ff14]" />
              ) : (
                <Copy className="w-4 h-4 text-[#86efac]" />
              )}
              <span>{copiedId === "blueprint" ? "Copied" : "Copy"}</span>
            </button>
          </div>

          <div className="flex-1 min-h-[260px] max-h-[380px] overflow-auto rounded-md border border-[#0d3815] bg-[#000000] p-3">
            <pre className="text-[11px] text-[#d1fae5] leading-relaxed whitespace-pre select-text">
              {activeBlueprint}
            </pre>
          </div>
        </section>
      </div>

      <section className="bg-[#020502] border border-[#0d3815] rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#0d3815] pb-2.5">
          <div className="flex items-center gap-2">
            <Server className="w-4 h-4 text-[#00ff66] shrink-0" />
            <h3 className="text-xs font-bold text-[#ffffff]">
              Multi-Device Fleet Nodes ({fleetNodes.length})
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={agentDownloadUrl}
              className="min-h-[38px] px-3 rounded-md bg-[#040e06] border border-[#0d3815] hover:border-[#00ff66]/50 text-[#86efac] text-xs flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-[#00ff66]" />
              <span>Termux Agent</span>
            </a>
            <button
              type="button"
              onClick={() => setShowAddNode((v) => !v)}
              className="min-h-[38px] px-3 rounded-md bg-[#002b0e] border border-[#00ff66]/50 text-[#00ff66] font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showAddNode ? "Close" : "Register Node"}</span>
            </button>
            <button
              type="button"
              onClick={refreshNodes}
              aria-label="Refresh fleet nodes"
              className="min-h-[38px] min-w-[38px] rounded-md bg-[#040e06] border border-[#0d3815] text-[#86efac] hover:text-[#00ff66] flex items-center justify-center cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingNodes ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {showAddNode && (
          <form
            onSubmit={handleUpsertNode}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-[#000000] border border-[#0d3815] rounded-md p-3"
          >
            <input
              type="text"
              value={nodeForm.id}
              onChange={(e) => setNodeForm((p) => ({ ...p, id: e.target.value }))}
              placeholder="Node ID (e.g. pixel-9-pro)"
              className="min-h-[44px] bg-[#001507] border border-[#0d3815] rounded px-3 text-xs text-[#ffffff] focus:outline-none focus:border-[#00ff66]"
            />
            <input
              type="text"
              value={nodeForm.name}
              onChange={(e) => setNodeForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="Display Name"
              className="min-h-[44px] bg-[#001507] border border-[#0d3815] rounded px-3 text-xs text-[#ffffff] focus:outline-none focus:border-[#00ff66]"
            />
            <select
              value={nodeForm.platform}
              onChange={(e) =>
                setNodeForm((p) => ({
                  ...p,
                  platform: e.target.value as FleetNode["platform"],
                }))
              }
              className="min-h-[44px] bg-[#001507] border border-[#0d3815] rounded px-3 text-xs text-[#ffffff] focus:outline-none focus:border-[#00ff66]"
            >
              <option value="termux_arm64">Termux ARM64</option>
              <option value="android_adb">Android ADB</option>
              <option value="ubuntu_x86_64">Ubuntu x86_64</option>
              <option value="other">Other POSIX</option>
            </select>
            <div className="flex gap-2">
              <input
                type="number"
                value={nodeForm.batteryPercent}
                onChange={(e) =>
                  setNodeForm((p) => ({ ...p, batteryPercent: e.target.value }))
                }
                placeholder="Batt %"
                min={0}
                max={100}
                className="w-1/2 min-h-[44px] bg-[#001507] border border-[#0d3815] rounded px-2.5 text-xs text-[#ffffff] focus:outline-none focus:border-[#00ff66]"
              />
              <input
                type="number"
                step="0.1"
                value={nodeForm.thermalC}
                onChange={(e) => setNodeForm((p) => ({ ...p, thermalC: e.target.value }))}
                placeholder="°C"
                className="w-1/2 min-h-[44px] bg-[#001507] border border-[#0d3815] rounded px-2.5 text-xs text-[#ffffff] focus:outline-none focus:border-[#00ff66]"
              />
            </div>
            {nodeError && (
              <div className="sm:col-span-2 lg:col-span-3 text-xs text-[#fca5a5]">
                {nodeError}
              </div>
            )}
            <button
              type="submit"
              className="min-h-[44px] px-4 rounded bg-[#00ff66] hover:bg-[#39ff14] text-[#000000] font-bold text-xs cursor-pointer sm:col-start-2 lg:col-start-4"
            >
              Send Heartbeat
            </button>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {fleetNodes.map((node) => (
            <div
              key={node.id}
              className="bg-[#000000] border border-[#0d3815] rounded-md p-3 flex flex-col gap-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#ffffff] truncate">{node.name}</div>
                  <div className="text-[11px] text-[#4ade80]/70 truncate">
                    {node.id} · {node.platform} ({node.arch})
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteNode(node.id)}
                  aria-label={`Remove node ${node.name}`}
                  className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded border border-[#0d3815] text-[#4ade80]/60 hover:text-[#f87171] hover:border-[#b91c1c] cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px] text-[#86efac] tabular-nums">
                <span className="flex items-center gap-1">
                  <Battery className="w-3.5 h-3.5 text-[#00ff66]" />
                  {node.batteryPercent !== null ? `${node.batteryPercent}%` : "N/A"}
                </span>
                <span className="flex items-center gap-1">
                  <Thermometer className="w-3.5 h-3.5 text-[#00ff66]" />
                  {node.thermalC !== null ? `${node.thermalC.toFixed(1)}°C` : "N/A"}
                </span>
                <span className="flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5 text-[#00ff66]" />
                  {node.wakeLock === null ? "Desktop" : node.wakeLock ? "Held" : "Released"}
                </span>
                <span className="flex items-center gap-1">
                  <Wifi className="w-3.5 h-3.5 text-[#00ff66]" />
                  {node.wireguardHandshakeSec !== null
                    ? `${node.wireguardHandshakeSec}s ago`
                    : "No WG"}
                </span>
              </div>
              {node.telemetrySamples && node.telemetrySamples.length >= 2 && (
                <div className="space-y-1 pt-1 border-t border-[#0d3815]/60">
                  <NodeSparkline
                    samples={node.telemetrySamples}
                    field="thermalC"
                    stroke="#00ff66"
                    label="Thermal"
                  />
                  {node.platform !== "ubuntu_x86_64" && (
                    <NodeSparkline
                      samples={node.telemetrySamples}
                      field="batteryPercent"
                      stroke="#38bdf8"
                      label="Battery"
                    />
                  )}
                </div>
              )}
              {node.tailscaleIp && (
                <div className="text-[10px] text-[#00ff66] tabular-nums truncate">
                  Tailscale: {node.tailscaleIp}
                  {node.tailscaleHostname ? ` (${node.tailscaleHostname})` : ""}
                </div>
              )}
              <div className="text-[10px] text-[#4ade80]/55 pt-1 border-t border-[#0d3815]/60 truncate">
                Last seen: {node.lastSeen.replace("T", " ").slice(0, 19)} UTC
              </div>
            </div>
          ))}
          {fleetNodes.length === 0 && (
            <p className="text-xs text-[#4ade80]/60 md:col-span-2 lg:col-span-3 py-2">
              No fleet nodes registered yet. Add one manually or run the Termux Agent script.
            </p>
          )}
        </div>
      </section>

      <section className="bg-[#020502] border border-[#0d3815] rounded-lg p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 border-b border-[#0d3815] pb-2.5">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#00ff66] shrink-0" />
            <h3 className="text-xs font-bold text-[#ffffff]">
              Recent Dispatch History ({historyItems.length})
            </h3>
          </div>
          <button
            type="button"
            onClick={refreshHistory}
            aria-label="Refresh dispatch history"
            className="min-h-[38px] min-w-[38px] rounded-md bg-[#040e06] border border-[#0d3815] text-[#86efac] hover:text-[#00ff66] flex items-center justify-center cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingHistory ? "animate-spin" : ""}`} />
          </button>
        </div>

        {historyItems.length === 0 ? (
          <p className="text-xs text-[#4ade80]/60 py-2">
            Dispatches you run here or send from Tasker, MacroDroid, or ADB will appear here
            for inspection and replay.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#0d3815] text-[#86efac] text-[11px]">
                  <th className="py-2 pr-3 font-medium">Action</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 pr-3 font-medium">Key</th>
                  <th className="py-2 pr-3 font-medium">Source</th>
                  <th className="py-2 text-right font-medium">Replay</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0d3815]/60">
                {historyItems.map((item, idx) => (
                  <tr
                    key={`${item.digest || item.idempotencyKey || idx}-${idx}`}
                    className="text-[#d1fae5]"
                  >
                    <td className="py-2.5 pr-3 whitespace-nowrap font-bold text-[#ffffff]">
                      {item.action || "unknown"}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap tabular-nums">
                      <span className={item.ok ? "text-[#39ff14]" : "text-[#f87171]"}>
                        exit {item.exitCode}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 max-w-[160px] truncate text-[#86efac]">
                      {item.idempotencyKey || "—"}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap text-[#4ade80]/75">
                      {item.source || "webhook"}
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleLoadHistoryItem(item)}
                        className="min-h-[34px] px-2.5 rounded bg-[#040e06] border border-[#0d3815] hover:border-[#00ff66]/50 text-[#00ff66] text-[11px] cursor-pointer"
                      >
                        Load
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="bg-[#020502] border border-[#0d3815] rounded-lg p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#0d3815] pb-2.5">
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-[#00ff66] shrink-0" />
            <h3 className="text-xs font-bold text-[#ffffff]">
              Android Intent & Deep-Link Builder
            </h3>
          </div>
          {onNavigateToTab && (
            <button
              type="button"
              onClick={() => onNavigateToTab(intentTab)}
              className="min-h-[38px] px-3 rounded-md bg-[#040e06] border border-[#0d3815] hover:border-[#00ff66]/50 text-[#86efac] text-xs flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
            >
              <Smartphone className="w-3.5 h-3.5 text-[#00ff66]" />
              <span>Preview {intentTab}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <label className="space-y-1.5 block">
            <span className="text-[11px] text-[#86efac] font-medium block">Target Module</span>
            <select
              value={intentTab}
              onChange={(e) => setIntentTab(e.target.value)}
              className="w-full min-h-[44px] bg-[#001507] border border-[#0d3815] rounded-md px-3 text-xs text-[#ffffff] focus:outline-none focus:border-[#00ff66]"
            >
              {DEEP_LINK_TABS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label} (?tab={t.id})
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 block">
            <span className="text-[11px] text-[#86efac] font-medium block">
              Android Browser Package
            </span>
            <input
              type="text"
              value={intentPackage}
              onChange={(e) => setIntentPackage(e.target.value)}
              className="w-full min-h-[44px] bg-[#001507] border border-[#0d3815] rounded-md px-3 text-xs text-[#ffffff] focus:outline-none focus:border-[#00ff66]"
            />
          </label>

          <label className="space-y-1.5 block">
            <span className="text-[11px] text-[#86efac] font-medium block">
              Broadcast Action Name
            </span>
            <input
              type="text"
              value={broadcastAction}
              onChange={(e) => setBroadcastAction(e.target.value)}
              className="w-full min-h-[44px] bg-[#001507] border border-[#0d3815] rounded-md px-3 text-xs text-[#ffffff] focus:outline-none focus:border-[#00ff66]"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {[
            { id: "deeplink", label: "Deep-Link URL", value: deepLinkUrl },
            { id: "intent_uri", label: "Android intent:// URI", value: intentUri },
            { id: "adb_start", label: "ADB am start", value: adbStartCmd },
            { id: "adb_broadcast", label: "ADB am broadcast", value: adbBroadcastCmd },
          ].map((item) => (
            <div
              key={item.id}
              className="bg-[#000000] border border-[#0d3815] rounded-md p-3 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#86efac] font-medium">{item.label}</span>
                <button
                  type="button"
                  onClick={() => handleCopy(item.value, item.id)}
                  className="min-h-[34px] px-2.5 rounded bg-[#040e06] border border-[#0d3815] text-[#d1fae5] hover:text-[#00ff66] text-[11px] flex items-center gap-1 cursor-pointer"
                >
                  {copiedId === item.id ? (
                    <Check className="w-3.5 h-3.5 text-[#39ff14]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedId === item.id ? "Copied" : "Copy"}</span>
                </button>
              </div>
              <code className="text-[11px] text-[#d1fae5] break-all select-text leading-relaxed">
                {item.value}
              </code>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-[#020502] border border-[#0d3815] rounded-lg p-4 space-y-3">
        <div className="flex items-center gap-2 border-b border-[#0d3815] pb-2.5">
          <Terminal className="w-4 h-4 text-[#00ff66] shrink-0" />
          <h3 className="text-xs font-bold text-[#ffffff]">
            POSIX Exit Code Contract for Tasker & ADB Chaining
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#0d3815] text-[#86efac] text-[11px]">
                <th className="py-2 pr-4 font-medium">Code</th>
                <th className="py-2 pr-4 font-medium">Symbol</th>
                <th className="py-2 pr-4 font-medium">Behavior</th>
                <th className="py-2 font-medium">Retry</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0d3815]/60">
              {POSIX_EXIT_CODES.map((row) => (
                <tr key={row.code} className="text-[#d1fae5]">
                  <td className="py-2.5 pr-4 tabular-nums font-bold text-[#00ff66]">
                    {row.code}
                  </td>
                  <td className="py-2.5 pr-4 whitespace-nowrap">{row.name}</td>
                  <td className="py-2.5 pr-4 text-[#4ade80]/85">{row.meaning}</td>
                  <td className="py-2.5 whitespace-nowrap text-[#86efac]">
                    {row.retryable ? "Safe to retry" : "Do not retry"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
        </>
      )}
    </div>
  );
}
