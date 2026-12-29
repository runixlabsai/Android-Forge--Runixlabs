export interface TailscalePeer {
  id: string;
  hostname: string;
  dnsName: string;
  tailscaleIp: string;
  os: string;
  online: boolean;
  tags: string[];
  relay?: string;
  lastSeen: string;
  isSelf?: boolean;
}

export interface TailscaleStatusSnapshot {
  tailnetName: string | null;
  magicDnsSuffix: string | null;
  selfNode: TailscalePeer | null;
  peers: TailscalePeer[];
  onlineCount: number;
}

export function isTailscaleIp(host: string): boolean {
  const cleaned = host.trim().toLowerCase().replace(/^\[|\]$/g, "");
  // Tailscale IPv4 CGNAT range: 100.64.0.0/10 (100.64.0.0 - 100.127.255.255)
  const ipv4Match = cleaned.match(/^100\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const second = Number(ipv4Match[1]);
    const third = Number(ipv4Match[2]);
    const fourth = Number(ipv4Match[3]);
    return second >= 64 && second <= 127 && third <= 255 && fourth <= 255;
  }
  // Tailscale IPv6 ULA range: fd7a:115c:a1e0::/48
  return cleaned.startsWith("fd7a:115c:a1e0:");
}

export function isMagicDnsHost(host: string): boolean {
  const cleaned = host.trim().toLowerCase().replace(/\.$/, "");
  return /^[a-z0-9-]+(\.[a-z0-9-]+)*\.ts\.net$/.test(cleaned);
}

export function isTailscaleEndpoint(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    return isTailscaleIp(parsed.hostname) || isMagicDnsHost(parsed.hostname);
  } catch {
    return false;
  }
}

export function sanitizeTailnetName(value: string | null | undefined): string {
  const cleaned = (value || "").trim().toLowerCase().replace(/[^a-z0-9.-]/g, "");
  return cleaned.slice(0, 120);
}

function normalizePeer(
  rawId: string,
  entry: Record<string, unknown>,
  isSelf: boolean
): TailscalePeer | null {
  const rawIps = Array.isArray(entry.TailscaleIPs) ? entry.TailscaleIPs : [];
  const ipv4 =
    rawIps.find((ip): ip is string => typeof ip === "string" && isTailscaleIp(ip) && !ip.includes(":")) ||
    rawIps.find((ip): ip is string => typeof ip === "string" && isTailscaleIp(ip)) ||
    "";

  if (!ipv4) return null;

  const hostName =
    typeof entry.HostName === "string" && entry.HostName.trim()
      ? entry.HostName.trim().slice(0, 64)
      : rawId.slice(0, 48);
  const dnsName =
    typeof entry.DNSName === "string"
      ? entry.DNSName.trim().replace(/\.$/, "").slice(0, 120)
      : "";
  const os = typeof entry.OS === "string" && entry.OS.trim() ? entry.OS.trim().slice(0, 32) : "unknown";
  const online = Boolean(entry.Online);
  const tags = Array.isArray(entry.Tags)
    ? entry.Tags.filter((t): t is string => typeof t === "string").slice(0, 8)
    : [];
  const relay =
    typeof entry.Relay === "string" && entry.Relay.trim()
      ? entry.Relay.trim().slice(0, 16)
      : undefined;
  const lastSeenRaw =
    typeof entry.LastSeen === "string" && entry.LastSeen.trim()
      ? entry.LastSeen.trim()
      : new Date().toISOString();

  const safeId = (dnsName.split(".")[0] || hostName || rawId)
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 64);

  return {
    id: safeId || `ts-node-${Math.random().toString(36).slice(2, 8)}`,
    hostname: hostName,
    dnsName,
    tailscaleIp: ipv4,
    os,
    online,
    tags,
    relay,
    lastSeen: lastSeenRaw,
    isSelf,
  };
}

export function parseTailscaleStatusJson(rawText: string): TailscaleStatusSnapshot {
  const parsed = JSON.parse(rawText) as Record<string, unknown>;
  const currentTailnet =
    parsed.CurrentTailnet && typeof parsed.CurrentTailnet === "object"
      ? (parsed.CurrentTailnet as Record<string, unknown>)
      : null;

  const tailnetName =
    (currentTailnet && typeof currentTailnet.Name === "string" && currentTailnet.Name.trim()) ||
    null;
  const magicDnsSuffix =
    (typeof parsed.MagicDNSSuffix === "string" && parsed.MagicDNSSuffix.trim()) ||
    (currentTailnet &&
      typeof currentTailnet.MagicDNSSuffix === "string" &&
      currentTailnet.MagicDNSSuffix.trim()) ||
    null;

  const selfRaw =
    parsed.Self && typeof parsed.Self === "object"
      ? (parsed.Self as Record<string, unknown>)
      : null;
  const selfNode = selfRaw ? normalizePeer("self", selfRaw, true) : null;

  const peersMap =
    parsed.Peer && typeof parsed.Peer === "object" && !Array.isArray(parsed.Peer)
      ? (parsed.Peer as Record<string, unknown>)
      : {};

  const peers: TailscalePeer[] = [];
  if (selfNode) peers.push(selfNode);

  for (const [key, value] of Object.entries(peersMap)) {
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const normalized = normalizePeer(key, value as Record<string, unknown>, false);
    if (normalized) peers.push(normalized);
  }

  return {
    tailnetName,
    magicDnsSuffix,
    selfNode,
    peers,
    onlineCount: peers.filter((p) => p.online).length,
  };
}

export function buildTailscaleServeCommands(
  localPort = 3000,
  ptyPort = 7681,
  magicDnsHost = "runix-hub.tailnet-name.ts.net"
): {
  serveHttps: string;
  serveMcpPath: string;
  servePty: string;
  funnelOptional: string;
  statusCheck: string;
  endpointUrl: string;
  mcpUrl: string;
} {
  const safeHost = sanitizeTailnetName(magicDnsHost) || "runix-hub.tailnet-name.ts.net";
  const safePort = Math.max(1, Math.min(65535, Math.floor(localPort)));
  const safePtyPort = Math.max(1, Math.min(65535, Math.floor(ptyPort)));

  return {
    serveHttps: `tailscale serve --bg --https=443 http://127.0.0.1:${safePort}`,
    serveMcpPath: `tailscale serve --bg --https=443 --set-path=/api/mcp http://127.0.0.1:${safePort}/api/mcp`,
    servePty: `tailscale serve --bg --https=8443 http://127.0.0.1:${safePtyPort}`,
    funnelOptional: `tailscale funnel --bg --https=443 http://127.0.0.1:${safePort}`,
    statusCheck: `tailscale serve status && tailscale status --json`,
    endpointUrl: `https://${safeHost}`,
    mcpUrl: `https://${safeHost}/api/mcp`,
  };
}

export function generateTailscaleAclPolicy(): string {
  return JSON.stringify(
    {
      tagOwners: {
        "tag:runix-hub": ["autogroup:admin"],
        "tag:runix-edge": ["autogroup:admin"],
        "tag:runix-mcp": ["autogroup:admin"],
      },
      acls: [
        {
          action: "accept",
          src: ["tag:runix-edge", "autogroup:member"],
          dst: ["tag:runix-hub:443", "tag:runix-hub:8443"],
        },
        {
          action: "accept",
          src: ["tag:runix-mcp"],
          dst: ["tag:runix-hub:443"],
        },
        {
          action: "accept",
          src: ["autogroup:admin"],
          dst: ["tag:runix-edge:22", "tag:runix-edge:7681", "tag:runix-edge:8022"],
        },
      ],
      nodeAttrs: [
        {
          target: ["tag:runix-hub"],
          attr: ["funnel"],
        },
      ],
      ssh: [
        {
          action: "check",
          src: ["autogroup:admin"],
          dst: ["tag:runix-edge", "tag:runix-hub"],
          users: ["autogroup:nonroot"],
        },
      ],
    },
    null,
    2
  );
}

export function generateTailscaleSetupScript(baseUrl: string): string {
  const safeBase = (baseUrl || "http://127.0.0.1:3000").trim().replace(/\/+$/, "");
  return `#!/usr/bin/env bash
# ==============================================================================
# Script: runix_tailscale_hub_setup.sh
# Purpose: Expose Runix Forge + MCP Server over your private Tailscale tailnet
#          using Tailscale Serve (zero public ports, automatic TLS certs).
# ==============================================================================

set -euo pipefail

APP_PORT="\${RUNIX_PORT:-3000}"
PTY_PORT="\${RUNIX_PTY_PORT:-7681}"
HUB_URL="\${RUNIX_URL:-${safeBase}}"
AUTH_TOKEN="\${RUNIX_AUTOMATION_TOKEN:-}"

if ! command -v tailscale >/dev/null 2>&1; then
  echo "[ERR] Tailscale CLI not found. Install from https://tailscale.com/download" >&2
  exit 127
fi

if ! command -v jq >/dev/null 2>&1; then
  echo "[ERR] jq not found. Install jq first." >&2
  exit 127
fi

echo "[1/4] Checking Tailscale connection state..."
if ! tailscale status >/dev/null 2>&1; then
  echo "[INFO] Tailscale not logged in. Run: sudo tailscale up --ssh --advertise-tags=tag:runix-hub"
  exit 1
fi

TS_DNS="\$(tailscale status --json | jq -r '.Self.DNSName // empty' | sed 's/\\.$//')"
TS_IP="\$(tailscale ip -4 | head -n1)"
echo "      Tailscale Node: \${TS_DNS:-unknown} (\${TS_IP})"

echo "[2/4] Configuring Tailscale Serve HTTPS proxy -> localhost:\${APP_PORT}..."
tailscale serve --bg --https=443 "http://127.0.0.1:\${APP_PORT}"

echo "[3/4] Syncing tailnet peer inventory into Runix Forge fleet store..."
STATUS_JSON="\$(tailscale status --json)"
AUTH_ARGS=()
if [ -n "\$AUTH_TOKEN" ]; then
  AUTH_ARGS=(-H "Authorization: Bearer \${AUTH_TOKEN}")
fi

curl -sS --max-time 20 -X POST "\${HUB_URL}/api/automation/tailscale" \\
  -H "Content-Type: application/json" \\
  -H "X-Runix-Source: tailscale_hub_setup" \\
  "\${AUTH_ARGS[@]}" \\
  -d "\$(jq -n --argjson status "\$STATUS_JSON" '{statusJson: \$status, autoSyncFleet: true}')" | jq .

echo "[4/4] Tailscale Serve active!"
echo "      Console URL : https://\${TS_DNS}"
echo "      Automation  : https://\${TS_DNS}/api/automation/dispatch"
echo "      MCP Server  : https://\${TS_DNS}/api/mcp"
echo "      (Optional public webhook) tailscale funnel --bg --https=443 http://127.0.0.1:\${APP_PORT}"
`;
}

export function generateTailscaleAndroidScript(baseUrl: string): string {
  const safeBase = (baseUrl || "https://runix-hub.tailnet-name.ts.net").trim().replace(/\/+$/, "");
  return `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# Script: ~/.yggdrasil/bin/runix_tailscale_android.sh
# Purpose: Android Termux + Tailscale edge node agent.
#          Uses the official Tailscale Android app VPN (no root required) and
#          reports battery, thermal, wake-lock, and Tailscale connectivity to
#          Runix Forge over MagicDNS HTTPS.
# ==============================================================================

set -euo pipefail

export PREFIX="\${PREFIX:-/data/data/com.termux/files/usr}"
export HOME="\${HOME:-/data/data/com.termux/files/home}"
RUNIX_URL="\${RUNIX_URL:-${safeBase}}"
NODE_ID="\${RUNIX_NODE_ID:-\$(getprop ro.product.device 2>/dev/null || hostname | tr -cd 'a-zA-Z0-9._-')}"
NODE_MODEL="\${RUNIX_NODE_NAME:-\$(getprop ro.product.model 2>/dev/null || echo Android-Node)}"
AUTH_TOKEN="\${RUNIX_AUTOMATION_TOKEN:-}"
INTERVAL_SEC="\${RUNIX_HEARTBEAT_SEC:-60}"

validate_environment() {
  for bin in curl jq; do
    if ! command -v "\$bin" >/dev/null 2>&1; then
      echo "[ERR] Missing binary: \$bin. Run: pkg install curl jq -y" >&2
      exit 127
    fi
  done
}

detect_tailscale_ip() {
  if command -v ip >/dev/null 2>&1; then
    ip -4 addr show 2>/dev/null | awk '/inet 100\\.(6[4-9]|[7-9][0-9]|1[0-1][0-9]|12[0-7])\\./{print \$2}' | cut -d/ -f1 | head -n1 || true
  fi
}

send_heartbeat() {
  local batt thermal ts_ip payload auth_args=()
  batt="null"
  if command -v termux-battery-status >/dev/null 2>&1; then
    batt="\$(termux-battery-status 2>/dev/null | jq -r '.percentage // "null"' || echo null)"
  fi

  thermal="null"
  if [ -r /sys/class/thermal/thermal_zone0/temp ]; then
    thermal="\$(awk '{printf "%.1f", \$1/1000}' /sys/class/thermal/thermal_zone0/temp 2>/dev/null || echo null)"
  fi

  ts_ip="\$(detect_tailscale_ip)"

  payload="\$(jq -n \\
    --arg id "\$NODE_ID" \\
    --arg name "\$NODE_MODEL" \\
    --arg arch "\$(uname -m || echo aarch64)" \\
    --arg tsIp "\$ts_ip" \\
    --argjson batt "\$batt" \\
    --argjson thermal "\$thermal" \\
    '{id: \$id, name: \$name, platform: "termux_arm64", arch: \$arch, batteryPercent: \$batt, thermalC: \$thermal, wakeLock: true, wireguardHandshakeSec: 0, tailscaleIp: (if \$tsIp == "" then null else \$tsIp end), tailnetOnline: (\$tsIp != ""), source: "tailscale_android_agent"}')"

  if [ -n "\$AUTH_TOKEN" ]; then
    auth_args=(-H "Authorization: Bearer \${AUTH_TOKEN}")
  fi

  curl -sS --max-time 15 -X POST "\${RUNIX_URL}/api/automation/nodes" \\
    -H "Content-Type: application/json" \\
    -H "X-Runix-Source: tailscale_android_agent" \\
    "\${auth_args[@]}" \\
    -d "\$payload" >/dev/null
}

trap 'termux-wake-unlock 2>/dev/null || true; exit 0' EXIT SIGINT SIGTERM
validate_environment

if command -v termux-wake-lock >/dev/null 2>&1; then
  termux-wake-lock 2>/dev/null || true
fi

echo "[RUNIX-TS] Reporting \${NODE_ID} to \${RUNIX_URL} every \${INTERVAL_SEC}s over Tailscale..."
if [ "\${1:-}" = "--once" ]; then
  send_heartbeat
  echo "[OK] Tailscale heartbeat delivered."
  exit 0
fi

while true; do
  send_heartbeat || echo "[WARN] Tailnet unreachable; retrying in \${INTERVAL_SEC}s" >&2
  sleep "\$INTERVAL_SEC"
done
`;
}

export function generateTailscalePtyBridgeScript(baseUrl: string): string {
  const safeBase = (baseUrl || "https://runix-hub.tailnet-name.ts.net").trim().replace(/\/+$/, "");
  return `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# Script: ~/.yggdrasil/bin/runix_tailscale_pty_bridge.sh
# Purpose: Binds a scoped Termux/Linux PTY WebSocket terminal (ttyd) strictly
#          to your private Tailscale interface (never 0.0.0.0) so Runix Forge
#          can connect safely over mTLS / Tailscale WireGuard encryption.
# Origin hint: ${safeBase}
# ==============================================================================

set -euo pipefail

PTY_PORT="\${RUNIX_PTY_PORT:-7681}"
TS_IFACE_IP="\${RUNIX_BIND_IP:-}"

if ! command -v ttyd >/dev/null 2>&1; then
  echo "[ERR] ttyd not found. Install via: pkg install ttyd -y (Termux) or apt install ttyd" >&2
  exit 127
fi

if [ -z "\$TS_IFACE_IP" ]; then
  if command -v tailscale >/dev/null 2>&1; then
    TS_IFACE_IP="\$(tailscale ip -4 | head -n1 || true)"
  elif command -v ip >/dev/null 2>&1; then
    TS_IFACE_IP="\$(ip -4 addr show 2>/dev/null | awk '/inet 100\\.(6[4-9]|[7-9][0-9]|1[0-1][0-9]|12[0-7])\\./{print \$2}' | cut -d/ -f1 | head -n1 || true)"
  fi
fi

if [ -z "\$TS_IFACE_IP" ]; then
  echo "[ERR] No Tailscale 100.64.0.0/10 IP detected. Connect Tailscale first or set RUNIX_BIND_IP." >&2
  exit 1
fi

echo "[RUNIX-PTY] Binding scoped shell strictly to tailnet \${TS_IFACE_IP}:\${PTY_PORT}"
echo "            Connect via: https://\$(hostname).<tailnet>.ts.net:8443"
echo "            Enable Tailscale Serve TLS proxy: tailscale serve --bg --https=8443 http://\${TS_IFACE_IP}:\${PTY_PORT}"

# Enforce read-only unless RUNIX_PTY_WRITABLE=1 is explicitly set
ARGS=(-i "\$TS_IFACE_IP" -p "\$PTY_PORT" -t fontSize=13 -t theme='{"background":"#000000","foreground":"#d1fae5","cursor":"#00ff66"}')
if [ "\${RUNIX_PTY_WRITABLE:-0}" = "1" ]; then
  ARGS+=(-W)
fi

exec ttyd "\${ARGS[@]}" "\${SHELL:-/data/data/com.termux/files/usr/bin/bash}"
`;
}
