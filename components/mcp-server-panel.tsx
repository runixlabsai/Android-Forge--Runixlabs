"use client";

import React, { useState, useMemo, useSyncExternalStore } from "react";
import { PlugZap, Play, Copy, Check, Download, Code2, AlertTriangle } from "lucide-react";
import {
  MCP_PROMPTS,
  MCP_PROTOCOL_VERSION,
  MCP_RESOURCES,
  MCP_TOOLS,
  generateMcpClientConfigs,
} from "@/lib/mcp-shared";

type ClientConfigKey = "claude" | "cursor" | "gemini" | "vscode" | "direct";
type McpTestKind = "tools/call" | "resources/read" | "prompts/get" | "initialize";

const TOOL_DEFAULT_ARGS: Record<string, Record<string, unknown>> = {
  runix_health_probe: { device: "mcp-console" },
  runix_fleet_status: {},
  runix_tailscale_topology: { magicDnsHost: "runix-hub.tailnet-name.ts.net", port: 3000 },
  runix_list_scaffolds: { targetFilter: "termux" },
  runix_android_intent: { tab: "automation", action: "health_probe" },
  runix_validate_script: {
    filename: "worker.sh",
    code: "#!/data/data/com.termux/files/usr/bin/bash\nset -euo pipefail\ntrap 'termux-wake-unlock || true' EXIT\ntermux-wake-lock\necho ok",
  },
  runix_calibrate_device: {
    autoRegister: false,
    probeText:
      "[ro.product.manufacturer]: [samsung]\n[ro.product.model]: [SM-X810]\n[ro.soc.model]: [SM8550-AC]\nMemTotal: 11732456 kB\ncores=8\nthermal_c=39.2",
  },
};

export function McpServerPanel() {
  const baseUrl = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "http://127.0.0.1:3000"
  );

  const [configTab, setConfigTab] = useState<ClientConfigKey>("claude");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [testKind, setTestKind] = useState<McpTestKind>("tools/call");
  const [selectedTool, setSelectedTool] = useState<string>("runix_fleet_status");
  const [selectedResource, setSelectedResource] = useState<string>(MCP_RESOURCES[0].uri);
  const [selectedPrompt, setSelectedPrompt] = useState<string>(MCP_PROMPTS[0].name);
  const [argsText, setArgsText] = useState<string>("{}");
  const [responseText, setResponseText] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState<boolean>(false);

  const configs = useMemo(() => generateMcpClientConfigs(baseUrl), [baseUrl]);

  const activeConfigText = useMemo(() => {
    switch (configTab) {
      case "claude":
        return configs.claudeDesktopJson;
      case "cursor":
        return configs.cursorJson;
      case "gemini":
        return configs.geminiCliJson;
      case "vscode":
        return configs.vscodeJson;
      case "direct":
        return configs.httpDirectJson;
    }
  }, [configTab, configs]);

  const handleCopy = (text: string, id: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text);
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleToolSelect = (toolName: string) => {
    setSelectedTool(toolName);
    setArgsText(JSON.stringify(TOOL_DEFAULT_ARGS[toolName] || {}, null, 2));
  };

  const handleExecuteMcp = async () => {
    setErrorMsg(null);
    setIsRunning(true);
    try {
      let body: Record<string, unknown>;
      if (testKind === "initialize") {
        body = {
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: {
            protocolVersion: MCP_PROTOCOL_VERSION,
            clientInfo: { name: "runix-console-tester", version: "2.4.0" },
            capabilities: {},
          },
        };
      } else if (testKind === "tools/call") {
        let parsedArgs: Record<string, unknown> = {};
        try {
          parsedArgs = JSON.parse(argsText || "{}");
        } catch {
          setErrorMsg("Tool arguments must be valid JSON.");
          setIsRunning(false);
          return;
        }
        body = {
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: selectedTool, arguments: parsedArgs },
        };
      } else if (testKind === "resources/read") {
        body = {
          jsonrpc: "2.0",
          id: 1,
          method: "resources/read",
          params: { uri: selectedResource },
        };
      } else {
        let parsedArgs: Record<string, unknown> = {};
        try {
          parsedArgs = JSON.parse(argsText || "{}");
        } catch {
          setErrorMsg("Prompt arguments must be valid JSON.");
          setIsRunning(false);
          return;
        }
        body = {
          jsonrpc: "2.0",
          id: 1,
          method: "prompts/get",
          params: { name: selectedPrompt, arguments: parsedArgs },
        };
      }

      const res = await fetch("/api/mcp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Runix-Source": "mcp_console_tester",
          "x-runix-console": "1",
        },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      setResponseText(JSON.stringify(data, null, 2));
      if (!res.ok) setErrorMsg(`HTTP ${res.status}`);
    } catch {
      setErrorMsg("Failed to reach /api/mcp.");
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* MCP Endpoint Overview */}
      <section className="bg-[#020502] border border-[#0d3815] rounded-lg p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#0d3815] pb-2.5">
          <div>
            <h3 className="text-xs font-bold text-[#ffffff] flex items-center gap-2">
              <PlugZap className="w-4 h-4 text-[#00ff66]" />
              <span>Model Context Protocol (MCP) Server</span>
            </h3>
            <p className="text-[11px] text-[#4ade80]/80 mt-0.5">
              Streamable HTTP JSON-RPC 2.0 endpoint ({MCP_PROTOCOL_VERSION}) exposing Runix Forge tools, Android automation, Tailscale topology, and hardware calibration to any MCP agent.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleCopy(`${baseUrl}/api/mcp`, "mcp_url")}
            className="min-h-[38px] px-3 rounded border border-[#0d3815] bg-[#040e06] text-[11px] text-[#00ff66] flex items-center gap-1.5 cursor-pointer self-start"
          >
            {copiedId === "mcp_url" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedId === "mcp_url" ? "Copied URL" : "Copy /api/mcp"}</span>
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 text-xs">
          <div className="p-2.5 rounded border border-[#0d3815] bg-[#040e06]">
            <div className="text-[10px] text-[#4ade80]/65">MCP Tools</div>
            <div className="text-sm font-bold text-[#00ff66] tabular-nums">{MCP_TOOLS.length}</div>
          </div>
          <div className="p-2.5 rounded border border-[#0d3815] bg-[#040e06]">
            <div className="text-[10px] text-[#4ade80]/65">Resources</div>
            <div className="text-sm font-bold text-[#ffffff] tabular-nums">{MCP_RESOURCES.length}</div>
          </div>
          <div className="p-2.5 rounded border border-[#0d3815] bg-[#040e06]">
            <div className="text-[10px] text-[#4ade80]/65">Prompts</div>
            <div className="text-sm font-bold text-[#86efac] tabular-nums">{MCP_PROMPTS.length}</div>
          </div>
        </div>

        {/* Client Config Switcher */}
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "claude" as const, label: "Claude Desktop" },
              { id: "cursor" as const, label: "Cursor" },
              { id: "gemini" as const, label: "Gemini CLI" },
              { id: "vscode" as const, label: "VS Code" },
              { id: "direct" as const, label: "HTTP JSON-RPC" },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setConfigTab(item.id)}
                className={`min-h-[34px] px-3 rounded border text-xs cursor-pointer ${
                  configTab === item.id
                    ? "bg-[#002b0e] border-[#00ff66]/60 text-[#00ff66] font-bold"
                    : "bg-[#040e06] border-[#0d3815] text-[#86efac]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleCopy(activeConfigText, "mcp_cfg")}
              className="min-h-[34px] px-3 rounded border border-[#0d3815] bg-[#040e06] text-[11px] text-[#d1fae5] flex items-center gap-1.5 cursor-pointer"
            >
              {copiedId === "mcp_cfg" ? (
                <Check className="w-3.5 h-3.5 text-[#39ff14]" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#86efac]" />
              )}
              <span>{copiedId === "mcp_cfg" ? "Copied Config" : "Copy Config"}</span>
            </button>
            <a
              href={`/api/automation/export?format=mcp_stdio_mjs&origin=${encodeURIComponent(baseUrl)}`}
              className="min-h-[34px] px-3 rounded bg-[#002b0e] border border-[#00ff66]/50 text-[11px] text-[#00ff66] font-bold flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Stdio Bridge (.mjs)</span>
            </a>
            <a
              href={`/api/automation/export?format=mcp_config_json&origin=${encodeURIComponent(baseUrl)}`}
              className="min-h-[34px] px-3 rounded border border-[#0d3815] bg-[#040e06] text-[11px] text-[#86efac] flex items-center gap-1.5"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>All Configs (.json)</span>
            </a>
          </div>

          <div className="max-h-56 overflow-auto rounded border border-[#0d3815] bg-[#000000] p-3">
            <pre className="text-[11px] text-[#d1fae5] leading-relaxed whitespace-pre select-text">
              {activeConfigText}
            </pre>
          </div>
        </div>
      </section>

      {/* Live MCP JSON-RPC Console */}
      <section className="bg-[#020502] border border-[#0d3815] rounded-lg p-4 space-y-3">
        <h3 className="text-xs font-bold text-[#ffffff] border-b border-[#0d3815] pb-2">
          Live MCP Request Tester
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
          <div className="space-y-1">
            <label htmlFor="mcp-method" className="text-[11px] text-[#86efac]">
              JSON-RPC Method
            </label>
            <select
              id="mcp-method"
              value={testKind}
              onChange={(e) => setTestKind(e.target.value as McpTestKind)}
              className="w-full min-h-[40px] px-2.5 rounded border border-[#0d3815] bg-[#000000] text-[#ffffff]"
            >
              <option value="tools/call">tools/call</option>
              <option value="resources/read">resources/read</option>
              <option value="prompts/get">prompts/get</option>
              <option value="initialize">initialize</option>
            </select>
          </div>

          {testKind === "tools/call" && (
            <div className="space-y-1">
              <label htmlFor="mcp-tool" className="text-[11px] text-[#86efac]">
                Tool Name
              </label>
              <select
                id="mcp-tool"
                value={selectedTool}
                onChange={(e) => handleToolSelect(e.target.value)}
                className="w-full min-h-[40px] px-2.5 rounded border border-[#0d3815] bg-[#000000] text-[#ffffff]"
              >
                {MCP_TOOLS.map((t) => (
                  <option key={t.name} value={t.name}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {testKind === "resources/read" && (
            <div className="space-y-1">
              <label htmlFor="mcp-res" className="text-[11px] text-[#86efac]">
                Resource URI
              </label>
              <select
                id="mcp-res"
                value={selectedResource}
                onChange={(e) => setSelectedResource(e.target.value)}
                className="w-full min-h-[40px] px-2.5 rounded border border-[#0d3815] bg-[#000000] text-[#ffffff]"
              >
                {MCP_RESOURCES.map((r) => (
                  <option key={r.uri} value={r.uri}>
                    {r.uri}
                  </option>
                ))}
              </select>
            </div>
          )}

          {testKind === "prompts/get" && (
            <div className="space-y-1">
              <label htmlFor="mcp-prompt" className="text-[11px] text-[#86efac]">
                Prompt Name
              </label>
              <select
                id="mcp-prompt"
                value={selectedPrompt}
                onChange={(e) => setSelectedPrompt(e.target.value)}
                className="w-full min-h-[40px] px-2.5 rounded border border-[#0d3815] bg-[#000000] text-[#ffffff]"
              >
                {MCP_PROMPTS.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {(testKind === "tools/call" || testKind === "prompts/get") && (
          <textarea
            value={argsText}
            onChange={(e) => setArgsText(e.target.value)}
            rows={4}
            className="w-full p-2.5 rounded border border-[#0d3815] bg-[#000000] text-[11px] text-[#d1fae5] focus:outline-none focus:border-[#00ff66]"
          />
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExecuteMcp}
            disabled={isRunning}
            className="min-h-[42px] px-4 rounded bg-[#00ff66] hover:bg-[#39ff14] disabled:opacity-60 text-[#000000] font-bold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{isRunning ? "Executing..." : "Send JSON-RPC"}</span>
          </button>
          {errorMsg && (
            <span className="text-[11px] text-[#fca5a5] flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              {errorMsg}
            </span>
          )}
        </div>

        {responseText && (
          <div className="max-h-72 overflow-auto rounded border border-[#0d3815] bg-[#000000] p-3">
            <pre className="text-[11px] text-[#d1fae5] whitespace-pre-wrap break-words select-text">
              {responseText}
            </pre>
          </div>
        )}
      </section>
    </div>
  );
}
