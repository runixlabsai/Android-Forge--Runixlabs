"use client";

import React, { useState, useEffect, useCallback, useMemo, useSyncExternalStore } from "react";
import {
  Network,
  Copy,
  Check,
  Download,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
  Bell,
  Terminal,
  Smartphone,
  Server,
} from "lucide-react";
import {
  buildTailscaleServeCommands,
  generateTailscaleAclPolicy,
  generateTailscaleAndroidScript,
  generateTailscalePtyBridgeScript,
  generateTailscaleSetupScript,
} from "@/lib/tailscale";
import {
  generateKotlinAndroidBridge,
  generateTwaManifestJson,
} from "@/lib/android-native";

interface TailscaleNodeSummary {
  id: string;
  name: string;
  platform: string;
  arch: string;
  tailscaleIp?: string | null;
  tailscaleHostname?: string | null;
  tailnetOnline?: boolean | null;
  tags?: string[];
  lastSeen: string;
}

interface AlertRules {
  enabled: boolean;
  thermalWarningC: number;
  thermalCriticalC: number;
  batteryLowPercent: number;
  offlineTimeoutSec: number;
  cooldownSec?: number;
  webhookUrl?: string | null;
}

interface ActiveAlert {
  nodeId: string;
  nodeName: string;
  kind: "thermal" | "battery" | "offline";
  severity: "critical" | "warning";
  message: string;
}

interface TailscaleMeshPanelProps {
  onNodeSynced?: () => void;
}

const SAMPLE_STATUS_JSON = `{
  "CurrentTailnet": { "Name": "example.ts.net", "MagicDNSSuffix": "example.ts.net" },
  "MagicDNSSuffix": "example.ts.net",
  "Self": {
    "HostName": "runix-hub",
    "DNSName": "runix-hub.example.ts.net.",
    "TailscaleIPs": ["100.101.102.10"],
    "OS": "linux",
    "Online": true,
    "Tags": ["tag:runix-hub"]
  },
  "Peer": {
    "tab-s9": {
      "HostName": "galaxy-tab-s9",
      "DNSName": "galaxy-tab-s9.example.ts.net.",
      "TailscaleIPs": ["100.101.102.22"],
      "OS": "android",
      "Online": true,
      "Tags": ["tag:runix-edge"]
    }
  }
}`;

export function TailscaleMeshPanel({ onNodeSynced }: TailscaleMeshPanelProps) {
  const baseUrl = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "http://127.0.0.1:3000"
  );

  const [magicDnsHost, setMagicDnsHost] = useState<string>("runix-hub.tailnet-name.ts.net");
  const [localPort, setLocalPort] = useState<string>("3000");
  const [tailnetNodes, setTailnetNodes] = useState<TailscaleNodeSummary[]>([]);
  const [callbacksEnabled, setCallbacksEnabled] = useState<boolean>(false);
  const [statusInput, setStatusInput] = useState<string>("");
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeArtifact, setActiveArtifact] = useState<
    "hub" | "android" | "pty" | "acl" | "twa" | "kotlin"
  >("hub");

  const [alertRules, setAlertRules] = useState<AlertRules>({
    enabled: true,
    thermalWarningC: 42,
    thermalCriticalC: 44,
    batteryLowPercent: 20,
    offlineTimeoutSec: 300,
    cooldownSec: 300,
    webhookUrl: "",
  });
  const [activeAlerts, setActiveAlerts] = useState<ActiveAlert[]>([]);
  const [vapidConfigured, setVapidConfigured] = useState<boolean>(false);
  const [alertNotice, setAlertNotice] = useState<string | null>(null);

  const loadTailscaleState = useCallback(async () => {
    try {
      const res = await fetch("/api/automation/tailscale", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        configuredTailnet?: string | null;
        tailnetCallbacksEnabled?: boolean;
        tailnetNodes?: TailscaleNodeSummary[];
      };
      if (data.configuredTailnet) setMagicDnsHost(data.configuredTailnet);
      setCallbacksEnabled(Boolean(data.tailnetCallbacksEnabled));
      if (Array.isArray(data.tailnetNodes)) setTailnetNodes(data.tailnetNodes);
    } catch {
      /* offline */
    }
  }, []);

  const loadAlertsState = useCallback(async () => {
    try {
      const res = await fetch("/api/automation/alerts", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        vapidConfigured?: boolean;
        rules?: AlertRules;
        activeAlerts?: ActiveAlert[];
      };
      setVapidConfigured(Boolean(data.vapidConfigured));
      if (data.rules) setAlertRules(data.rules);
      if (Array.isArray(data.activeAlerts)) setActiveAlerts(data.activeAlerts);
    } catch {
      /* offline */
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      void loadTailscaleState();
      void loadAlertsState();
    });
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      void loadAlertsState();
    }, 30_000);
    return () => clearInterval(timer);
  }, [loadTailscaleState, loadAlertsState]);

  const serveCommands = useMemo(() => {
    const numericPort = Number(localPort);
    return buildTailscaleServeCommands(
      Number.isFinite(numericPort) && numericPort > 0 ? numericPort : 3000,
      7681,
      magicDnsHost
    );
  }, [localPort, magicDnsHost]);

  const artifactContent = useMemo(() => {
    const originHint =
      magicDnsHost && magicDnsHost !== "runix-hub.tailnet-name.ts.net"
        ? `https://${magicDnsHost.replace(/^https?:\/\//, "")}`
        : baseUrl;
    switch (activeArtifact) {
      case "hub":
        return {
          filename: "runix_tailscale_hub_setup.sh",
          format: "tailscale_setup_sh",
          text: generateTailscaleSetupScript(originHint),
        };
      case "android":
        return {
          filename: "runix_tailscale_android.sh",
          format: "tailscale_android_sh",
          text: generateTailscaleAndroidScript(originHint),
        };
      case "pty":
        return {
          filename: "runix_tailscale_pty_bridge.sh",
          format: "tailscale_pty_bridge_sh",
          text: generateTailscalePtyBridgeScript(originHint),
        };
      case "acl":
        return {
          filename: "runix-tailscale-acl.hujson",
          format: "tailscale_acl_json",
          text: generateTailscaleAclPolicy(),
        };
      case "twa":
        return {
          filename: "twa-manifest.json",
          format: "twa_manifest_json",
          text: generateTwaManifestJson(originHint),
        };
      case "kotlin":
        return {
          filename: "RunixAndroidBridge.kt",
          format: "kotlin_bridge_kt",
          text: generateKotlinAndroidBridge(originHint),
        };
    }
  }, [activeArtifact, baseUrl, magicDnsHost]);

  const handleCopy = (text: string, id: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text);
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleSyncStatusJson = async () => {
    setSyncError(null);
    setSyncNotice(null);
    const trimmed = statusInput.trim();
    if (!trimmed) {
      setSyncError("Paste output from `tailscale status --json` first.");
      return;
    }
    setIsSyncing(true);
    try {
      const res = await fetch("/api/automation/tailscale", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Runix-Source": "console_ui",
          "x-runix-console": "1",
        },
        body: JSON.stringify({ statusJson: trimmed, autoSyncFleet: true }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        syncedCount?: number;
        snapshot?: { magicDnsSuffix?: string | null; selfNode?: { dnsName?: string } | null };
      };
      if (!res.ok || !data.ok) {
        setSyncError(data.error || `HTTP ${res.status}`);
        return;
      }
      if (data.snapshot?.selfNode?.dnsName) {
        setMagicDnsHost(data.snapshot.selfNode.dnsName);
      }
      setSyncNotice(`Synced ${data.syncedCount ?? 0} Tailscale peer(s) into the fleet registry.`);
      await loadTailscaleState();
      await loadAlertsState();
      onNodeSynced?.();
    } catch {
      setSyncError("Failed to reach /api/automation/tailscale.");
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSaveAlertRules = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlertNotice(null);
    try {
      const res = await fetch("/api/automation/alerts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Runix-Source": "console_ui",
          "x-runix-console": "1",
        },
        body: JSON.stringify({
          rules: {
            ...alertRules,
            webhookUrl: alertRules.webhookUrl?.trim() ? alertRules.webhookUrl.trim() : null,
          },
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        rules?: AlertRules;
        activeAlerts?: ActiveAlert[];
      };
      if (res.ok && data.ok) {
        if (data.rules) setAlertRules({ ...data.rules, webhookUrl: data.rules.webhookUrl ?? "" });
        if (Array.isArray(data.activeAlerts)) setActiveAlerts(data.activeAlerts);
        setAlertNotice("Alert thresholds and webhook settings saved.");
      } else {
        setAlertNotice(data.error || "Unable to save alert thresholds.");
      }
    } catch {
      setAlertNotice("Unable to save alert thresholds right now.");
    }
  };

  const handleTestWebhook = async () => {
    setAlertNotice(null);
    try {
      const res = await fetch("/api/automation/alerts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Runix-Source": "console_ui",
          "x-runix-console": "1",
        },
        body: JSON.stringify({ testWebhook: true }),
      });
      const data = (await res.json()) as { ok?: boolean; status?: string };
      setAlertNotice(`Webhook test status: ${data.status || (data.ok ? "sent" : "failed")}`);
    } catch {
      setAlertNotice("Webhook test request failed.");
    }
  };

  const handleTestBrowserNotification = async () => {
    setAlertNotice(null);
    if (typeof window === "undefined" || !("Notification" in window)) {
      setAlertNotice("Browser notifications are not supported in this context.");
      return;
    }
    const permission =
      Notification.permission === "granted"
        ? "granted"
        : await Notification.requestPermission();
    if (permission !== "granted") {
      setAlertNotice(`Notification permission: ${permission}.`);
      return;
    }
    new Notification("Runix Forge Alert Test", {
      body: "Fleet alert notifications are enabled on this device.",
      icon: "/pwa-192x192.png",
    });
    setAlertNotice("Browser test notification dispatched.");
  };

  return (
    <div className="space-y-4">
      {/* Top Status Banner */}
      <section className="bg-[#020502] border border-[#0d3815] rounded-lg p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#0d3815] pb-2.5">
          <div>
            <h3 className="text-xs font-bold text-[#ffffff] flex items-center gap-2">
              <Network className="w-4 h-4 text-[#00ff66]" />
              <span>Tailscale Private Mesh &amp; Zero-Port Serve</span>
            </h3>
            <p className="text-[11px] text-[#4ade80]/80 mt-0.5">
              Connect Android devices, Termux agents, and MCP hosts over private WireGuard/MagicDNS HTTPS without opening public ports.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              void loadTailscaleState();
              void loadAlertsState();
            }}
            className="min-h-[38px] px-3 rounded border border-[#0d3815] bg-[#040e06] hover:bg-[#001507] text-[11px] text-[#86efac] flex items-center gap-1.5 cursor-pointer self-start"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
          <div className="p-2.5 rounded border border-[#0d3815] bg-[#040e06]">
            <div className="text-[10px] text-[#4ade80]/65">Synced Tailnet Nodes</div>
            <div className="text-sm font-bold text-[#ffffff] tabular-nums">{tailnetNodes.length}</div>
          </div>
          <div className="p-2.5 rounded border border-[#0d3815] bg-[#040e06]">
            <div className="text-[10px] text-[#4ade80]/65">Tailnet Callbacks</div>
            <div className={`text-sm font-bold ${callbacksEnabled ? "text-[#39ff14]" : "text-[#fde68a]"}`}>
              {callbacksEnabled ? "Enabled (100.64/10)" : "Disabled (Strict)"}
            </div>
          </div>
          <div className="p-2.5 rounded border border-[#0d3815] bg-[#040e06]">
            <div className="text-[10px] text-[#4ade80]/65">Web Push VAPID</div>
            <div className={`text-sm font-bold ${vapidConfigured ? "text-[#39ff14]" : "text-[#86efac]"}`}>
              {vapidConfigured ? "Configured" : "Set env keys"}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          <div className="md:col-span-2 space-y-1">
            <label htmlFor="ts-magic-dns" className="text-[11px] text-[#86efac]">
              MagicDNS Hostname
            </label>
            <input
              id="ts-magic-dns"
              type="text"
              value={magicDnsHost}
              onChange={(e) => setMagicDnsHost(e.target.value)}
              placeholder="runix-hub.your-tailnet.ts.net"
              className="w-full min-h-[42px] px-3 rounded border border-[#0d3815] bg-[#000000] text-xs text-[#ffffff] focus:outline-none focus:border-[#00ff66]"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="ts-local-port" className="text-[11px] text-[#86efac]">
              Local App Port
            </label>
            <input
              id="ts-local-port"
              type="number"
              value={localPort}
              onChange={(e) => setLocalPort(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded border border-[#0d3815] bg-[#000000] text-xs text-[#ffffff] focus:outline-none focus:border-[#00ff66]"
            />
          </div>
        </div>

        <div className="space-y-2">
          {[
            { id: "ts_serve", label: "Serve Runix Forge & APIs (Private Tailnet HTTPS)", cmd: serveCommands.serveHttps },
            { id: "ts_pty", label: "Serve Scoped Termux PTY Bridge (Port 8443)", cmd: serveCommands.servePty },
            { id: "ts_funnel", label: "Optional Public Funnel (External Webhooks Only)", cmd: serveCommands.funnelOptional },
          ].map((item) => (
            <div key={item.id} className="p-2.5 rounded border border-[#0d3815] bg-[#000000] space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] text-[#4ade80]/75">{item.label}</span>
                <button
                  type="button"
                  onClick={() => handleCopy(item.cmd, item.id)}
                  className="text-[10px] text-[#00ff66] hover:text-[#39ff14] flex items-center gap-1 cursor-pointer"
                >
                  {copiedId === item.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedId === item.id ? "Copied" : "Copy"}</span>
                </button>
              </div>
              <pre className="text-[11px] text-[#d1fae5] whitespace-pre-wrap break-all select-text">
                {item.cmd}
              </pre>
            </div>
          ))}
        </div>
      </section>

      {/* Import tailscale status --json */}
      <section className="bg-[#020502] border border-[#0d3815] rounded-lg p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#0d3815] pb-2">
          <div className="flex items-center gap-2">
            <Server className="w-4 h-4 text-[#00ff66]" />
            <h3 className="text-xs font-bold text-[#ffffff]">Import Tailscale Peers</h3>
          </div>
          <button
            type="button"
            onClick={() => setStatusInput(SAMPLE_STATUS_JSON)}
            className="text-[11px] text-[#86efac] hover:text-[#00ff66] underline cursor-pointer self-start"
          >
            Load sample JSON
          </button>
        </div>

        <textarea
          value={statusInput}
          onChange={(e) => setStatusInput(e.target.value)}
          rows={5}
          placeholder="Paste output from: tailscale status --json"
          className="w-full p-3 rounded border border-[#0d3815] bg-[#000000] text-[11px] text-[#d1fae5] focus:outline-none focus:border-[#00ff66]"
        />

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSyncStatusJson}
            disabled={isSyncing}
            className="min-h-[42px] px-4 rounded bg-[#00ff66] hover:bg-[#39ff14] disabled:opacity-60 text-[#000000] font-bold text-xs cursor-pointer"
          >
            {isSyncing ? "Syncing..." : "Sync Peers to Fleet"}
          </button>
          {syncNotice && (
            <span className="text-[11px] text-[#39ff14] flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              {syncNotice}
            </span>
          )}
          {syncError && (
            <span className="text-[11px] text-[#fca5a5] flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              {syncError}
            </span>
          )}
        </div>

        {tailnetNodes.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-2 border-t border-[#0d3815]/60">
            {tailnetNodes.map((n) => (
              <div
                key={n.id}
                className="p-2.5 rounded border border-[#0d3815] bg-[#040e06] text-[11px] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-bold text-[#ffffff] truncate">{n.name}</div>
                  <div className="text-[#86efac] truncate">{n.tailscaleHostname || n.id}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[#00ff66] font-bold tabular-nums">{n.tailscaleIp}</div>
                  <div className={n.tailnetOnline ? "text-[#39ff14]" : "text-[#4ade80]/60"}>
                    {n.tailnetOnline ? "Online" : "Offline"}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Exportable Tailscale, PTY & Native Android Companion Pack */}
      <section className="bg-[#020502] border border-[#0d3815] rounded-lg p-4 space-y-3">
        <div className="flex items-center gap-2 border-b border-[#0d3815] pb-2">
          <Terminal className="w-4 h-4 text-[#00ff66]" />
          <h3 className="text-xs font-bold text-[#ffffff]">
            Tailscale Scripts, PTY Bridge &amp; Native Android Companion
          </h3>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "hub" as const, label: "Hub Setup" },
            { id: "android" as const, label: "Android Agent" },
            { id: "pty" as const, label: "PTY Bridge" },
            { id: "acl" as const, label: "ACL Policy" },
            { id: "twa" as const, label: "TWA Manifest" },
            { id: "kotlin" as const, label: "Kotlin Bridge" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveArtifact(tab.id)}
              className={`min-h-[36px] px-3 rounded border text-xs cursor-pointer transition-colors ${
                activeArtifact === tab.id
                  ? "bg-[#002b0e] border-[#00ff66]/60 text-[#00ff66] font-bold"
                  : "bg-[#040e06] border-[#0d3815] text-[#86efac]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4ade80]/80">
          <span className="flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5 text-[#00ff66]" />
            <span>{artifactContent.filename}</span>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleCopy(artifactContent.text, "ts_artifact")}
              className="min-h-[34px] px-3 rounded border border-[#0d3815] bg-[#040e06] text-[#d1fae5] flex items-center gap-1.5 cursor-pointer"
            >
              {copiedId === "ts_artifact" ? (
                <Check className="w-3.5 h-3.5 text-[#39ff14]" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#86efac]" />
              )}
              <span>{copiedId === "ts_artifact" ? "Copied" : "Copy"}</span>
            </button>
            <a
              href={`/api/automation/export?format=${artifactContent.format}&origin=${encodeURIComponent(baseUrl)}`}
              className="min-h-[34px] px-3 rounded bg-[#002b0e] border border-[#00ff66]/50 text-[#00ff66] font-bold flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </a>
          </div>
        </div>

        <div className="max-h-64 overflow-auto rounded border border-[#0d3815] bg-[#000000] p-3">
          <pre className="text-[11px] text-[#d1fae5] leading-relaxed whitespace-pre select-text">
            {artifactContent.text}
          </pre>
        </div>
      </section>

      {/* Thermal, Battery & Offline Alert Thresholds */}
      <section className="bg-[#020502] border border-[#0d3815] rounded-lg p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 border-b border-[#0d3815] pb-2">
          <h3 className="text-xs font-bold text-[#ffffff] flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#00ff66]" />
            <span>Fleet Thermal, Battery &amp; Offline Alert Rules</span>
          </h3>
          <span className="text-[10px] text-[#86efac]">
            {activeAlerts.length} active alert(s)
          </span>
        </div>

        <form onSubmit={handleSaveAlertRules} className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
          <label className="space-y-1">
            <span className="text-[10px] text-[#86efac]">Thermal Warn (°C)</span>
            <input
              type="number"
              step="0.5"
              value={alertRules.thermalWarningC}
              onChange={(e) =>
                setAlertRules((r) => ({ ...r, thermalWarningC: Number(e.target.value) }))
              }
              className="w-full min-h-[38px] px-2.5 rounded border border-[#0d3815] bg-[#000000] text-[#ffffff]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] text-[#86efac]">Thermal Crit (°C)</span>
            <input
              type="number"
              step="0.5"
              value={alertRules.thermalCriticalC}
              onChange={(e) =>
                setAlertRules((r) => ({ ...r, thermalCriticalC: Number(e.target.value) }))
              }
              className="w-full min-h-[38px] px-2.5 rounded border border-[#0d3815] bg-[#000000] text-[#ffffff]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] text-[#86efac]">Battery Low (%)</span>
            <input
              type="number"
              value={alertRules.batteryLowPercent}
              onChange={(e) =>
                setAlertRules((r) => ({ ...r, batteryLowPercent: Number(e.target.value) }))
              }
              className="w-full min-h-[38px] px-2.5 rounded border border-[#0d3815] bg-[#000000] text-[#ffffff]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] text-[#86efac]">Offline Timeout (s)</span>
            <input
              type="number"
              value={alertRules.offlineTimeoutSec}
              onChange={(e) =>
                setAlertRules((r) => ({ ...r, offlineTimeoutSec: Number(e.target.value) }))
              }
              className="w-full min-h-[38px] px-2.5 rounded border border-[#0d3815] bg-[#000000] text-[#ffffff]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] text-[#86efac]">Cooldown (s)</span>
            <input
              type="number"
              value={alertRules.cooldownSec ?? 300}
              onChange={(e) =>
                setAlertRules((r) => ({ ...r, cooldownSec: Number(e.target.value) }))
              }
              className="w-full min-h-[38px] px-2.5 rounded border border-[#0d3815] bg-[#000000] text-[#ffffff]"
            />
          </label>
          <label className="space-y-1 col-span-2 md:col-span-3">
            <span className="text-[10px] text-[#86efac]">
              Optional Outbound Webhook URL (ntfy / Discord / Slack / HTTPS)
            </span>
            <input
              type="url"
              value={alertRules.webhookUrl ?? ""}
              onChange={(e) =>
                setAlertRules((r) => ({ ...r, webhookUrl: e.target.value }))
              }
              placeholder="https://ntfy.sh/your-private-topic"
              className="w-full min-h-[38px] px-2.5 rounded border border-[#0d3815] bg-[#000000] text-[#ffffff]"
            />
          </label>
          <div className="col-span-2 md:col-span-4 flex flex-wrap items-center gap-2 pt-1">
            <label className="flex items-center gap-2 text-[11px] text-[#d1fae5] cursor-pointer mr-2">
              <input
                type="checkbox"
                checked={alertRules.enabled}
                onChange={(e) => setAlertRules((r) => ({ ...r, enabled: e.target.checked }))}
                className="accent-[#00ff66]"
              />
              <span>Alerts Enabled</span>
            </label>
            <button
              type="submit"
              className="min-h-[38px] px-4 rounded bg-[#002b0e] hover:bg-[#003d14] border border-[#00ff66]/50 text-[#00ff66] font-bold text-xs cursor-pointer"
            >
              Save Thresholds
            </button>
            <button
              type="button"
              onClick={() => void handleTestWebhook()}
              className="min-h-[38px] px-3 rounded bg-[#040e06] border border-[#0d3815] hover:border-[#00ff66]/40 text-[#86efac] text-xs cursor-pointer"
            >
              Test Webhook
            </button>
            <button
              type="button"
              onClick={() => void handleTestBrowserNotification()}
              className="min-h-[38px] px-3 rounded bg-[#040e06] border border-[#0d3815] hover:border-[#00ff66]/40 text-[#86efac] text-xs cursor-pointer"
            >
              Test Notification
            </button>
            {alertNotice && <span className="text-[11px] text-[#39ff14]">{alertNotice}</span>}
          </div>
        </form>

        {activeAlerts.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-[#0d3815]/60">
            {activeAlerts.map((alert, idx) => (
              <div
                key={`${alert.nodeId}-${alert.kind}-${idx}`}
                className={`p-2 rounded border text-[11px] flex items-center gap-2 ${
                  alert.severity === "critical"
                    ? "bg-[#260000] border-[#ef4444]/50 text-[#fca5a5]"
                    : "bg-[#261f00] border-[#ffdd00]/40 text-[#fde68a]"
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{alert.message}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
