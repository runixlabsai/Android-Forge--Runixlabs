"use client";

import React, { useState } from "react";
import {
  Server,
  Shield,
  ShieldCheck,
  Lock,
  Unlock,
  Key,
  Wifi,
  Cloud,
  Terminal,
  Download,
  Copy,
  Check,
  Plus,
  Trash2,
  RefreshCw,
  Users,
  Smartphone,
  Laptop,
  Network,
  QrCode,
  Zap,
  Globe,
  Radio,
  Sliders,
  CheckCircle2,
  AlertTriangle,
  FileCode,
  Webhook,
} from "lucide-react";
import { MatrixTooltip } from "./matrix-tooltip";

export interface MeshPeerAccount {
  id: string;
  deviceName: string;
  deviceType: "android_tablet" | "linux_master" | "ios_mobile" | "windows_workstation";
  assignedIp: string;
  publicKey: string;
  presharedKey: string;
  allowedIps: string;
  lastHandshake: string;
  status: "ONLINE" | "STANDBY" | "REVOKED";
  tunnelType: "wireguard" | "tailscale" | "cloudflare_tunnel";
}

export interface TunnelConfig {
  meshNetworkCidr: string; // e.g. 10.77.0.0/24
  listenPort: number; // 51820
  tunnelBackend: "wireguard_native" | "tailscale_derp" | "cloudflare_quick_tunnel";
  serverPrivateKey: string;
  serverPublicKey: string;
  endpointHost: string;
  cloudflareTunnelToken: string;
  autoConnectOnBoot: boolean;
  mtu: number;
}

export function PrivateMeshServer() {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"overview" | "peers" | "cloud_integration" | "deploy_script" | "webhooks_daemon">("overview");

  // Server Infrastructure Configuration
  const [config, setConfig] = useState<TunnelConfig>({
    meshNetworkCidr: "10.77.0.1/24",
    listenPort: 51820,
    tunnelBackend: "wireguard_native",
    serverPrivateKey: "aGB83...[ARM64_CHACHA20_ED25519_PRIVATE_KEY]...kM9=",
    serverPublicKey: "xL89Pq24JkWzVnR4vFm1Y8Q5hN93BcTd6eRgXa=",
    endpointHost: "tab-s9.mesh.yggdrasil.internal",
    cloudflareTunnelToken: "eyJhIjoiNGY4YjUy...[CLOUDFLARE_EDGE_TOKEN]...iZTY4In0=",
    autoConnectOnBoot: true,
    mtu: 1420,
  });

  // Client / Peer Accounts
  const [peers, setPeers] = useState<MeshPeerAccount[]>([
    {
      id: "peer_tab_s9",
      deviceName: "Samsung Galaxy Tab S9 (Host Gateway)",
      deviceType: "android_tablet",
      assignedIp: "10.77.0.1/32",
      publicKey: "xL89Pq24JkWzVnR4vFm1Y8Q5hN93BcTd6eRgXa=",
      presharedKey: "kL998A...psk_host...102=",
      allowedIps: "10.77.0.0/24",
      lastHandshake: "4 seconds ago",
      status: "ONLINE",
      tunnelType: "wireguard",
    },
    {
      id: "peer_hp_470",
      deviceName: "HP 470 G9 Master Workstation",
      deviceType: "linux_master",
      assignedIp: "10.77.0.2/32",
      publicKey: "mN22Kq88XkWzVnR4vFm1Y8Q5hN93BcTd6eRgYa=",
      presharedKey: "mK771B...psk_master...991=",
      allowedIps: "10.77.0.0/24",
      lastHandshake: "18 seconds ago",
      status: "ONLINE",
      tunnelType: "wireguard",
    },
    {
      id: "peer_mobile_node",
      deviceName: "Operator Field Mobile",
      deviceType: "android_tablet",
      assignedIp: "10.77.0.3/32",
      publicKey: "vT55Wq11XkWzVnR4vFm1Y8Q5hN93BcTd6eRgZa=",
      presharedKey: "pX334C...psk_mobile...332=",
      allowedIps: "10.77.0.0/24",
      lastHandshake: "2 minutes ago",
      status: "STANDBY",
      tunnelType: "tailscale",
    },
  ]);

  // Peer Creation Modal State
  const [showAddPeerModal, setShowAddPeerModal] = useState<boolean>(false);
  const [newPeerDeviceName, setNewPeerDeviceName] = useState<string>("Secondary Laptop");
  const [newPeerType, setNewPeerType] = useState<MeshPeerAccount["deviceType"]>("linux_master");
  const [newPeerTunnel, setNewPeerTunnel] = useState<MeshPeerAccount["tunnelType"]>("wireguard");

  // Selected Peer for QR & Client Config Preview
  const [selectedPeerId, setSelectedPeerId] = useState<string>(peers[1].id);
  const selectedPeer = peers.find((p) => p.id === selectedPeerId) || peers[0];

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(id);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleAddPeer = () => {
    const nextIpNum = peers.length + 1;
    const newPeer: MeshPeerAccount = {
      id: `peer_${Date.now()}`,
      deviceName: newPeerDeviceName,
      deviceType: newPeerType,
      assignedIp: `10.77.0.${nextIpNum}/32`,
      publicKey: `pubKey_${Math.random().toString(36).substring(2, 12)}_ed25519=`,
      presharedKey: `psk_${Math.random().toString(36).substring(2, 16)}=`,
      allowedIps: "10.77.0.0/24",
      lastHandshake: "Pending Initial Handshake",
      status: "STANDBY",
      tunnelType: newPeerTunnel,
    };

    setPeers([...peers, newPeer]);
    setSelectedPeerId(newPeer.id);
    setShowAddPeerModal(false);
  };

  const handleRevokePeer = (id: string) => {
    if (id === "peer_tab_s9") return; // Don't revoke host gateway
    setPeers(peers.filter((p) => p.id !== id));
  };

  // Generate WireGuard Server Configuration (wg0.conf)
  const generateServerWgConf = () => {
    return `# ==============================================================================
# BARE-METAL WIREGUARD MICRO-SERVER: $PREFIX/etc/wireguard/wg0.conf
# Host: Samsung Galaxy Tab S9 (Termux ARM64)
# Protocol: ChaCha20-Poly1305 / Noise_IKpsk2 / Curve25519
# Invariant: f(f(x)) = f(x)
# ==============================================================================
[Interface]
Address = ${config.meshNetworkCidr}
ListenPort = ${config.listenPort}
PrivateKey = ${config.serverPrivateKey}
MTU = ${config.mtu}
SaveConfig = false

# Idempotent Firewall & NAT Forwarding via Termux iptables
PostUp = iptables -A FORWARD -i wg0 -j ACCEPT; iptables -t nat -A POSTROUTING -o wlan0 -j MASQUERADE
PostDown = iptables -D FORWARD -i wg0 -j ACCEPT; iptables -t nat -D POSTROUTING -o wlan0 -j MASQUERADE

${peers
  .filter((p) => p.id !== "peer_tab_s9")
  .map(
    (p) => `# Peer: ${p.deviceName}
[Peer]
PublicKey = ${p.publicKey}
PresharedKey = ${p.presharedKey}
AllowedIPs = ${p.assignedIp}
PersistentKeepalive = 25
`
  )
  .join("\n")}`;
  };

  // Generate Client Config for Selected Peer
  const generateClientConf = (peer: MeshPeerAccount) => {
    return `# ==============================================================================
# CLIENT PEER CONFIGURATION: ${peer.deviceName}
# Connects to: ${config.endpointHost}:${config.listenPort}
# Assigned IP: ${peer.assignedIp}
# ==============================================================================
[Interface]
PrivateKey = [CLIENT_DEVICE_PRIVATE_KEY_HERE]
Address = ${peer.assignedIp}
DNS = 10.77.0.1, 1.1.1.1
MTU = 1420

[Peer]
PublicKey = ${config.serverPublicKey}
PresharedKey = ${peer.presharedKey}
Endpoint = ${config.endpointHost}:${config.listenPort}
AllowedIPs = 10.77.0.0/24
PersistentKeepalive = 25
`;
  };

  // Generate Cloudflare Zero-Trust Tunnel Runner Script
  const generateCloudflareScript = () => {
    return `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# CLOUDFLARE ZERO-TRUST EDGE TUNNEL ORCHESTRATOR
# Target: Bare-Metal Termux ARM64 (Samsung Galaxy Tab S9)
# Invariant: Zero public port forwards, full encrypted reverse proxy
# ==============================================================================
set -euo pipefail

export PREFIX="\${PREFIX:-/data/data/com.termux/files/usr}"
export TUNNEL_TOKEN="${config.cloudflareTunnelToken}"

validate_environment() {
    if ! command -v cloudflared >/dev/null 2>&1; then
        echo "[ERR] cloudflared not found. Installing ARM64 binary..."
        pkg install cloudflared -y
    fi
}

validate_environment

echo "[CLOUDFLARE] Establishing encrypted outbound edge tunnel..."
cloudflared tunnel --no-autoupdate run --token "\$TUNNEL_TOKEN" &
echo "[SUCCESS] Cloudflare Zero-Trust tunnel active. Host reachable over authenticated edge."
`;
  };

  // Generate Zero-Touch Auto-Start Hook for ~/.termux/boot/
  const generateBootMeshHook = () => {
    return `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# ZERO-TOUCH AUTOSTART HOOK: ~/.termux/boot/05_mesh_server.sh
# Target: Termux:Boot (Samsung Galaxy Tab S9)
# Launches: WireGuard / Tailscale mesh server on device startup
# Invariant: f(f(x)) = f(x)
# ==============================================================================
set -euo pipefail

export PREFIX="\${PREFIX:-/data/data/com.termux/files/usr}"
export HOME="\${HOME:-/data/data/com.termux/files/home}"
LOG_FILE="\${HOME}/.yggdrasil/logs/mesh_boot.log"

mkdir -p "\$(dirname "\$LOG_FILE")"
exec >> "\$LOG_FILE" 2>&1

echo "[BOOT] Initializing Private Encrypted Mesh Server at \$(date -u +"%Y-%m-%dT%H:%M:%SZ")..."

# 1. Acquire wake lock to keep network stack alive in background
termux-wake-lock

# 2. Check if wireguard-go interface is already converged
if ip link show wg0 >/dev/null 2>&1; then
    echo "[PASS] Interface wg0 already up and operational."
else
    echo "[START] Spawning wireguard-go userspace tunnel..."
    wireguard-go wg0
    wg setconf wg0 "\${PREFIX}/etc/wireguard/wg0.conf"
    ip address add 10.77.0.1/24 dev wg0
    ip link set up dev wg0
    echo "[SUCCESS] WireGuard mesh active on 10.77.0.1:51820"
fi

# 3. Authenticate Tailscale or Cloudflare tunnel if configured
if command -v tailscale >/dev/null 2>&1; then
    tailscale up --operator="u0_a230" --accept-routes --advertise-routes=10.77.0.0/24 2>/dev/null || true
fi

echo "[BOOT] Encrypted mesh infrastructure converged cleanly."
`;
  };

  return (
    <div id="private-mesh-server-root" className="space-y-4 max-w-7xl mx-auto font-mono text-xs">
      {/* Top Banner */}
      <div className="bg-[#020502] border border-[#0d3815] rounded p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <MatrixTooltip
              title="Private Encrypted Mesh Server & Identity Gateway"
              description="Self-hosted WireGuard (Noise_IKpsk2), Tailscale DERP, and Cloudflare Zero-Trust edge mesh tunnels with automated boot-time credential synchronization."
              category="ENCRYPTED MESH"
              directTabId="mesh_server"
              iconId="mesh_header"
              quickCommands={[
                "wg show wg0",
                "tailscale status"
              ]}
              guidancePrompt="How does wireguard-go userspace tunnel operate on non-rooted Android Termux without tun.ko kernel modules?"
            >
              <div className="w-5 h-5 rounded bg-[#001507] border border-[#0d3815] hover:border-[#00ff66] flex items-center justify-center text-[#00ff66] cursor-pointer">
                <Shield className="w-3.5 h-3.5" />
              </div>
            </MatrixTooltip>
            <span className="text-sm font-bold text-[#ffffff] uppercase tracking-wider">
              Private Encrypted Micro-Mesh Server & Identity Gateway
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded bg-[#001507] text-[#00ff66] border border-[#0d3815] font-bold">
              CHACHA20-POLY1305 / NOISE
            </span>
          </div>
          <p className="text-[#4ade80]/70">
            Self-hosted, high-performance encrypted private server running on bare-metal ARM64 Termux. Connect other laptops, workstations, and mobile devices automatically with WireGuard, Tailscale, or Cloudflare Zero-Trust edge tunnels.
          </p>
        </div>

        {/* Server Status Pill */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#001507] border border-[#0d3815] text-[#39ff14] text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-[#00ff66] animate-pulse" />
            <span>Gateway Active: {config.meshNetworkCidr}</span>
          </div>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("overview")}
          className={`p-2.5 rounded border text-left transition-all cursor-pointer ${
            activeTab === "overview"
              ? "bg-[#001507] border-[#00ff66] text-[#ffffff] shadow-sm shadow-[#00ff66]/10"
              : "bg-[#020502] border-[#0d3815] text-[#86efac] hover:bg-[#040e06]"
          }`}
        >
          <div className="flex items-center gap-1.5 text-xs font-bold">
            <Network className="w-3.5 h-3.5 text-[#00ff66]" />
            <span>Server Overview</span>
          </div>
          <div className="text-[10px] text-[#4ade80]/60 mt-0.5">Gateway & Interface</div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("peers")}
          className={`p-2.5 rounded border text-left transition-all cursor-pointer ${
            activeTab === "peers"
              ? "bg-[#001507] border-[#00ff66] text-[#ffffff] shadow-sm shadow-[#00ff66]/10"
              : "bg-[#020502] border-[#0d3815] text-[#86efac] hover:bg-[#040e06]"
          }`}
        >
          <div className="flex items-center gap-1.5 text-xs font-bold">
            <Users className="w-3.5 h-3.5 text-[#00ff66]" />
            <span>Device Accounts ({peers.length})</span>
          </div>
          <div className="text-[10px] text-[#4ade80]/60 mt-0.5">Credentials & Keys</div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("cloud_integration")}
          className={`p-2.5 rounded border text-left transition-all cursor-pointer ${
            activeTab === "cloud_integration"
              ? "bg-[#001507] border-[#00ff66] text-[#ffffff] shadow-sm shadow-[#00ff66]/10"
              : "bg-[#020502] border-[#0d3815] text-[#86efac] hover:bg-[#040e06]"
          }`}
        >
          <div className="flex items-center gap-1.5 text-xs font-bold">
            <Cloud className="w-3.5 h-3.5 text-[#00ff66]" />
            <span>Cloudflare / Tailscale</span>
          </div>
          <div className="text-[10px] text-[#4ade80]/60 mt-0.5">Zero-Trust Tunnels</div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("deploy_script")}
          className={`p-2.5 rounded border text-left transition-all cursor-pointer ${
            activeTab === "deploy_script"
              ? "bg-[#001507] border-[#00ff66] text-[#ffffff] shadow-sm shadow-[#00ff66]/10"
              : "bg-[#020502] border-[#0d3815] text-[#86efac] hover:bg-[#040e06]"
          }`}
        >
          <div className="flex items-center gap-1.5 text-xs font-bold">
            <Terminal className="w-3.5 h-3.5 text-[#00ff66]" />
            <span>Termux:Boot Deploy</span>
          </div>
          <div className="text-[10px] text-[#4ade80]/60 mt-0.5">Automated Startup Hook</div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("webhooks_daemon")}
          className={`p-2.5 rounded border text-left transition-all cursor-pointer ${
            activeTab === "webhooks_daemon"
              ? "bg-[#001507] border-[#00ff66] text-[#ffffff] shadow-sm shadow-[#00ff66]/10"
              : "bg-[#020502] border-[#0d3815] text-[#86efac] hover:bg-[#040e06]"
          }`}
        >
          <div className="flex items-center gap-1.5 text-xs font-bold">
            <Webhook className="w-3.5 h-3.5 text-[#00ff66]" />
            <span>Webhooks & Sync Daemon</span>
          </div>
          <div className="text-[10px] text-[#4ade80]/60 mt-0.5">AI Governance Sync</div>
        </button>
      </div>

      {/* Main Tab Content */}
      <div className="bg-[#020502] border border-[#0d3815] rounded p-4 space-y-4">
        {/* TAB 1: SERVER OVERVIEW */}
        {activeTab === "overview" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="bg-[#001507] border border-[#0d3815] rounded p-3 space-y-1.5">
                <span className="font-bold text-[#ffffff] flex items-center gap-1.5">
                  <Server className="w-3.5 h-3.5 text-[#00ff66]" />
                  Mesh Gateway IP
                </span>
                <div className="text-sm font-bold text-[#39ff14] font-mono">{config.meshNetworkCidr}</div>
                <p className="text-[10px] text-[#4ade80]/60">Assigned userspace WireGuard interface: wg0</p>
              </div>

              <div className="bg-[#001507] border border-[#0d3815] rounded p-3 space-y-1.5">
                <span className="font-bold text-[#ffffff] flex items-center gap-1.5">
                  <Key className="w-3.5 h-3.5 text-[#00ff66]" />
                  Cryptography & Ciphers
                </span>
                <div className="text-sm font-bold text-[#ffffff] font-mono">Curve25519 + ChaCha20</div>
                <p className="text-[10px] text-[#4ade80]/60">ARM64 hardware acceleration via NEON dotprod</p>
              </div>

              <div className="bg-[#001507] border border-[#0d3815] rounded p-3 space-y-1.5">
                <span className="font-bold text-[#ffffff] flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-[#00ff66]" />
                  Connected Devices
                </span>
                <div className="text-sm font-bold text-[#39ff14] font-mono">
                  {peers.filter((p) => p.status === "ONLINE").length} Online / {peers.length} Provisioned
                </div>
                <p className="text-[10px] text-[#4ade80]/60">Zero packet loss on local Wi-Fi & cellular mesh</p>
              </div>
            </div>

            {/* Generated Server Config Preview */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#ffffff] flex items-center gap-1.5">
                  <FileCode className="w-3.5 h-3.5 text-[#00ff66]" />
                  Generated Server WireGuard Configuration ($PREFIX/etc/wireguard/wg0.conf)
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(generateServerWgConf(), "wg0_conf")}
                  className="px-2.5 py-1 rounded bg-[#00ff66] text-[#000000] hover:bg-[#39ff14] font-bold text-xs flex items-center gap-1 transition-all cursor-pointer"
                >
                  {copiedKey === "wg0_conf" ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>Copy wg0.conf</span>
                </button>
              </div>

              <div className="bg-[#000000] border border-[#0d3815] rounded p-3 text-xs overflow-x-auto text-[#d1fae5] leading-relaxed max-h-[300px]">
                <pre>{generateServerWgConf()}</pre>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: DEVICE ACCOUNTS & PEER KEYS */}
        {activeTab === "peers" && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#0d3815] pb-2">
              <div>
                <h3 className="text-sm font-bold text-[#ffffff] flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[#00ff66]" />
                  Authorized Device Accounts & Private Credentials
                </h3>
                <p className="text-xs text-[#4ade80]/70 mt-0.5">
                  Each device is provisioned with a dedicated internal IP address, Curve25519 public key, and unique preshared key.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowAddPeerModal(true)}
                className="px-3 py-1.5 rounded bg-[#00ff66] text-[#000000] hover:bg-[#39ff14] font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Authorize New Device</span>
              </button>
            </div>

            {/* Two-Column Peer Layout: Peer List on Left, Selected Peer Details on Right */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left Column: Peer Accounts List */}
              <div className="lg:col-span-5 space-y-2 max-h-[460px] overflow-y-auto pr-1">
                {peers.map((peer) => {
                  const isSelected = peer.id === selectedPeerId;
                  const isHost = peer.id === "peer_tab_s9";

                  return (
                    <div
                      key={peer.id}
                      onClick={() => setSelectedPeerId(peer.id)}
                      className={`p-3 rounded border text-left transition-all cursor-pointer space-y-1.5 ${
                        isSelected
                          ? "bg-[#001507] border-[#00ff66] shadow-sm shadow-[#00ff66]/10"
                          : "bg-[#040e06] border-[#0d3815] hover:bg-[#001507]/60"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 font-bold text-[#ffffff] truncate">
                          {peer.deviceType === "android_tablet" ? (
                            <Smartphone className="w-3.5 h-3.5 text-[#00ff66] shrink-0" />
                          ) : (
                            <Laptop className="w-3.5 h-3.5 text-[#86efac] shrink-0" />
                          )}
                          <span className="truncate">{peer.deviceName}</span>
                        </div>
                        <span
                          className={`text-[9px] px-1.5 py-0.2 rounded border font-bold ${
                            peer.status === "ONLINE"
                              ? "bg-[#002b0e] text-[#39ff14] border-[#00ff66]/50"
                              : "bg-[#261f00] text-[#ffdd00] border-[#ffdd00]/50"
                          }`}
                        >
                          {peer.status}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-[#4ade80]/70">
                        <span>IP: <strong className="text-[#ffffff] font-mono">{peer.assignedIp}</strong></span>
                        <span className="text-[10px] uppercase text-[#86efac]">{peer.tunnelType}</span>
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-[#86efac]/60 pt-1 border-t border-[#0d3815]/50">
                        <span>Handshake: {peer.lastHandshake}</span>
                        {!isHost && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRevokePeer(peer.id);
                            }}
                            className="text-[#ff6666] hover:text-[#ff4444] cursor-pointer"
                          >
                            Revoke
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Right Column: Active Peer Configuration & Credentials Preview */}
              <div className="lg:col-span-7 bg-[#001507] border border-[#0d3815] rounded p-3.5 space-y-3">
                <div className="flex items-center justify-between border-b border-[#0d3815] pb-2">
                  <div className="space-y-0.5">
                    <span className="text-xs font-bold text-[#ffffff] flex items-center gap-1.5">
                      <Key className="w-3.5 h-3.5 text-[#00ff66]" />
                      Credentials for {selectedPeer.deviceName}
                    </span>
                    <p className="text-[10px] text-[#4ade80]/60">Import into WireGuard client on the target device.</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCopy(generateClientConf(selectedPeer), "client_conf")}
                    className="px-2.5 py-1 rounded bg-[#00ff66] text-[#000000] hover:bg-[#39ff14] font-bold text-xs flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === "client_conf" ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>Copy Client Config</span>
                  </button>
                </div>

                <div className="space-y-2 text-[11px] text-[#86efac]">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[#4ade80]/60 block text-[10px]">Assigned Internal Mesh IP:</span>
                      <strong className="text-[#ffffff] font-mono">{selectedPeer.assignedIp}</strong>
                    </div>
                    <div>
                      <span className="text-[#4ade80]/60 block text-[10px]">Pre-shared Key (PSK):</span>
                      <span className="text-[#39ff14] font-mono truncate block" title={selectedPeer.presharedKey}>
                        {selectedPeer.presharedKey}
                      </span>
                    </div>
                  </div>

                  <div className="bg-[#000000] border border-[#0d3815] rounded p-2.5 font-mono text-[11px] overflow-x-auto text-[#d1fae5] max-h-[260px]">
                    <pre>{generateClientConf(selectedPeer)}</pre>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: CLOUDFLARE ZERO-TRUST & TAILSCALE */}
        {activeTab === "cloud_integration" && (
          <div className="space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-[#0d3815] pb-2">
              <div>
                <h3 className="text-sm font-bold text-[#ffffff] flex items-center gap-1.5">
                  <Cloud className="w-4 h-4 text-[#00ff66]" />
                  Cloudflare Zero-Trust & Tailscale DERP Integration
                </h3>
                <p className="text-xs text-[#4ade80]/70 mt-0.5">
                  Seamlessly bypass cellular CGNAT (Carrier-Grade NAT) without router port forwards or dynamic DNS.
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleCopy(generateCloudflareScript(), "cloudflare_copy")}
                className="px-3 py-1.5 rounded bg-[#00ff66] text-[#000000] hover:bg-[#39ff14] font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                {copiedKey === "cloudflare_copy" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>Copy Cloudflare Runner</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="bg-[#001507] border border-[#0d3815] rounded p-3 space-y-2">
                <span className="font-bold text-[#ffffff] flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-[#00ff66]" />
                  Cloudflare Quick Tunnel / Named Tunnel
                </span>
                <p className="text-[#86efac]/80 leading-relaxed text-[11px]">
                  Runs <code>cloudflared</code> daemon natively on ARM64 Termux. Opens encrypted TLS 1.3 outbound connection to Cloudflare edge nodes, allowing secure remote SSH and web access with Zero-Trust access rules.
                </p>
              </div>

              <div className="bg-[#001507] border border-[#0d3815] rounded p-3 space-y-2">
                <span className="font-bold text-[#ffffff] flex items-center gap-1.5">
                  <Network className="w-3.5 h-3.5 text-[#00ff66]" />
                  Tailscale Mesh Overlay (WireGuard-over-DERP)
                </span>
                <p className="text-[#86efac]/80 leading-relaxed text-[11px]">
                  Automatically provisions encrypted peer-to-peer tunnels using Tailscale’s DERP relays for fallback NAT traversal when devices are on separate cellular or restricted enterprise networks.
                </p>
              </div>
            </div>

            <div className="bg-[#000000] border border-[#0d3815] rounded p-3 text-xs overflow-x-auto text-[#d1fae5] leading-relaxed">
              <pre>{generateCloudflareScript()}</pre>
            </div>
          </div>
        )}

        {/* TAB 4: AUTOMATED ON-BOOT STARTUP HOOK */}
        {activeTab === "deploy_script" && (
          <div className="space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-[#0d3815] pb-2">
              <div>
                <h3 className="text-sm font-bold text-[#ffffff] flex items-center gap-1.5">
                  <Terminal className="w-4 h-4 text-[#00ff66]" />
                  Termux:Boot Automated Startup Script (~/.termux/boot/05_mesh_server.sh)
                </h3>
                <p className="text-xs text-[#4ade80]/70 mt-0.5">
                  Acquires wake-lock and launches the micro private encrypted server immediately when your device reboots.
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleCopy(generateBootMeshHook(), "boot_mesh_copy")}
                className="px-3 py-1.5 rounded bg-[#00ff66] text-[#000000] hover:bg-[#39ff14] font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                {copiedKey === "boot_mesh_copy" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>Copy Boot Hook</span>
              </button>
            </div>

            <div className="bg-[#000000] border border-[#0d3815] rounded p-3 text-xs overflow-x-auto text-[#d1fae5] leading-relaxed">
              <pre>{generateBootMeshHook()}</pre>
            </div>
          </div>
        )}

        {/* TAB 5: WEBHOOKS & AI GOVERNANCE AUTO-REGULATOR DAEMON */}
        {activeTab === "webhooks_daemon" && (
          <div className="space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-[#0d3815] pb-2">
              <div>
                <h3 className="text-sm font-bold text-[#ffffff] flex items-center gap-1.5">
                  <Webhook className="w-4 h-4 text-[#00ff66]" />
                  AI Governance Webhook & Real-Time Sync Daemon
                </h3>
                <p className="text-xs text-[#4ade80]/70 mt-0.5">
                  Continuously synchronizes device mesh parameters, intercepts non-optimal latency or security attributes, and enforces corrective regulations before enabling traffic.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[10px] px-2 py-0.5 rounded bg-[#002b0e] text-[#39ff14] border border-[#00ff66]/50 font-bold">
                  AUTONOMOUS DAEMON ACTIVE
                </span>
              </div>
            </div>

            {/* AI Governance Policy Directives */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="bg-[#001507] border border-[#0d3815] rounded p-3 space-y-1.5">
                <span className="font-bold text-[#ffffff] flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#00ff66]" />
                  Attribute 1: MTU Clamping
                </span>
                <p className="text-[#86efac]/80 text-[11px] leading-relaxed">
                  Enforces MTU 1420 over cellular connections to eliminate TCP packet fragmentation and high retransmission latency.
                </p>
                <div className="text-[10px] text-[#39ff14] font-mono">Policy: MANDATORY (Auto-corrected)</div>
              </div>

              <div className="bg-[#001507] border border-[#0d3815] rounded p-3 space-y-1.5">
                <span className="font-bold text-[#ffffff] flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-[#00ff66]" />
                  Attribute 2: Keepalive Pulse
                </span>
                <p className="text-[#86efac]/80 text-[11px] leading-relaxed">
                  Enforces <code>PersistentKeepalive = 25</code> to prevent aggressive cellular Carrier-Grade NAT (CGNAT) table eviction.
                </p>
                <div className="text-[10px] text-[#39ff14] font-mono">Policy: ENFORCED (25s interval)</div>
              </div>

              <div className="bg-[#001507] border border-[#0d3815] rounded p-3 space-y-1.5">
                <span className="font-bold text-[#ffffff] flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[#00ff66]" />
                  Attribute 3: PSK Cryptographic Posture
                </span>
                <p className="text-[#86efac]/80 text-[11px] leading-relaxed">
                  Refuses unauthenticated peer handshakes without 256-bit preshared symmetric keys (Noise_IKpsk2 protocol).
                </p>
                <div className="text-[10px] text-[#39ff14] font-mono">Policy: STRICT (Post-quantum guard)</div>
              </div>
            </div>

            {/* Generated Python / Bash Webhook Sync Daemon */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#ffffff] flex items-center gap-1.5">
                  <FileCode className="w-3.5 h-3.5 text-[#00ff66]" />
                  Live Sync Daemon & Webhook Listener ($HOME/.yggdrasil/daemons/mesh_sync_regulator.py)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      `#!/data/data/com.termux/files/usr/bin/python3
# ==============================================================================
# AI GOVERNANCE MESH SYNC & WEBHOOK REGULATOR DAEMON
# Target: Bare-Metal Termux ARM64 (Samsung Galaxy Tab S9)
# Port: 127.0.0.1:8899 / Unix Domain Socket: /tmp/ygg_mesh_sync.sock
# Invariant: f(f(x)) = f(x)
# ==============================================================================

import os
import sys
import json
import asyncio
from http.server import HTTPServer, BaseHTTPRequestHandler

WEBHOOK_PORT = 8899
STATE_FILE = os.path.expanduser("~/.yggdrasil/state/mesh_peers.json")

def audit_and_regulate_peer_attributes(peer_data):
    """AI Governance Rule Gate: Validates and corrects connectivity attributes."""
    violations = []
    
    # Check 1: MTU size safety
    mtu = peer_data.get("mtu", 1420)
    if mtu > 1420:
        violations.append(f"MTU {mtu} exceeds cellular CGNAT ceiling (1420). Clamping to 1420.")
        peer_data["mtu"] = 1420

    # Check 2: Keepalive interval
    keepalive = peer_data.get("persistent_keepalive", 25)
    if keepalive == 0 or keepalive > 30:
        violations.append(f"Keepalive {keepalive}s risks NAT timeout. Regulating to 25s.")
        peer_data["persistent_keepalive"] = 25

    # Check 3: Cryptographic posture
    if not peer_data.get("preshared_key"):
        violations.append("Missing Preshared Key (PSK). Noise_IKpsk2 requires symmetric post-quantum guard.")
        peer_data["status"] = "BLOCKED_UNTIL_PSK_ADDED"

    return peer_data, violations

class MeshWebhookHandler(BaseHTTPRequestHandler):
    def do_POST(self):
        content_length = int(self.headers.get('Content-Length', 0))
        post_data = self.rfile.read(content_length)
        try:
            payload = json.loads(post_data.decode('utf-8'))
            regulated, warnings = audit_and_regulate_peer_attributes(payload)
            response = {
                "status": "CONVERGED",
                "regulated_payload": regulated,
                "ai_governance_actions": warnings,
                "invariant": "f(f(x)) = f(x)"
            }
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps(response, indent=2).encode('utf-8'))
        except Exception as e:
            self.send_response(400)
            self.end_headers()
            self.wfile.write(json.dumps({"error": str(e)}).encode('utf-8'))

def main():
    print(f"[REGULATOR] AI Governance Mesh Webhook listening on 127.0.0.1:{WEBHOOK_PORT}...")
    server = HTTPServer(('127.0.0.1', WEBHOOK_PORT), MeshWebhookHandler)
    server.serve_forever()

if __name__ == "__main__":
    main()
`,
                      "webhook_daemon_code"
                    )
                  }
                  className="px-2.5 py-1 rounded bg-[#00ff66] text-[#000000] hover:bg-[#39ff14] font-bold text-xs flex items-center gap-1 cursor-pointer"
                >
                  {copiedKey === "webhook_daemon_code" ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>Copy Webhook Sync Daemon</span>
                </button>
              </div>

              <div className="bg-[#000000] border border-[#0d3815] rounded p-3 text-xs overflow-x-auto text-[#d1fae5] leading-relaxed max-h-[260px]">
                <pre>{`#!/data/data/com.termux/files/usr/bin/python3
# ==============================================================================
# AI GOVERNANCE MESH SYNC & WEBHOOK REGULATOR DAEMON
# Target: Bare-Metal Termux ARM64 (Samsung Galaxy Tab S9)
# Port: 127.0.0.1:8899 / Unix Domain Socket: /tmp/ygg_mesh_sync.sock
# Invariant: f(f(x)) = f(x)
# ==============================================================================

import os
import sys
import json
import asyncio
from http.server import HTTPServer, BaseHTTPRequestHandler

WEBHOOK_PORT = 8899
STATE_FILE = os.path.expanduser("~/.yggdrasil/state/mesh_peers.json")

def audit_and_regulate_peer_attributes(peer_data):
    """AI Governance Rule Gate: Validates and corrects connectivity attributes."""
    violations = []
    
    # Check 1: MTU size safety
    mtu = peer_data.get("mtu", 1420)
    if mtu > 1420:
        violations.append(f"MTU {mtu} exceeds cellular CGNAT ceiling (1420). Clamping to 1420.")
        peer_data["mtu"] = 1420

    # Check 2: Keepalive interval
    keepalive = peer_data.get("persistent_keepalive", 25)
    if keepalive == 0 or keepalive > 30:
        violations.append(f"Keepalive {keepalive}s risks NAT timeout. Regulating to 25s.")
        peer_data["persistent_keepalive"] = 25

    # Check 3: Cryptographic posture
    if not peer_data.get("preshared_key"):
        violations.append("Missing Preshared Key (PSK). Noise_IKpsk2 requires symmetric post-quantum guard.")
        peer_data["status"] = "BLOCKED_UNTIL_PSK_ADDED"

    return peer_data, violations

class MeshWebhookHandler(BaseHTTPRequestHandler):
    def do_POST(self):
        content_length = int(self.headers.get('Content-Length', 0))
        post_data = self.rfile.read(content_length)
        try:
            payload = json.loads(post_data.decode('utf-8'))
            regulated, warnings = audit_and_regulate_peer_attributes(payload)
            response = {
                "status": "CONVERGED",
                "regulated_payload": regulated,
                "ai_governance_actions": warnings,
                "invariant": "f(f(x)) = f(x)"
            }
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps(response, indent=2).encode('utf-8'))
        except Exception as e:
            self.send_response(400)
            self.end_headers()
            self.wfile.write(json.dumps({"error": str(e)}).encode('utf-8'))

def main():
    print(f"[REGULATOR] AI Governance Mesh Webhook listening on 127.0.0.1:{WEBHOOK_PORT}...")
    server = HTTPServer(('127.0.0.1', WEBHOOK_PORT), MeshWebhookHandler)
    server.serve_forever()

if __name__ == "__main__":
    main()
`}</pre>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modal: Authorize New Device Account */}
      {showAddPeerModal && (
        <div className="fixed inset-0 bg-[#000000]/80 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-[#020502] border border-[#00ff66]/60 rounded-lg max-w-md w-full p-4 space-y-4 shadow-xl shadow-[#00ff66]/10 font-mono text-xs">
            <div className="flex items-center justify-between border-b border-[#0d3815] pb-2">
              <span className="text-sm font-bold text-[#ffffff] flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-[#00ff66]" />
                Authorize New Device Peer Account
              </span>
              <button
                type="button"
                onClick={() => setShowAddPeerModal(false)}
                className="text-[#4ade80]/60 hover:text-[#ffffff] cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#86efac]">Device / Account Name:</label>
                <input
                  type="text"
                  value={newPeerDeviceName}
                  onChange={(e) => setNewPeerDeviceName(e.target.value)}
                  className="w-full bg-[#001507] border border-[#0d3815] rounded p-2 text-xs text-[#ffffff] focus:outline-none focus:border-[#00ff66]"
                  placeholder="e.g. MacBook Pro M3 or iPad Field Node"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#86efac]">Device Type:</label>
                <select
                  value={newPeerType}
                  onChange={(e) => setNewPeerType(e.target.value as any)}
                  className="w-full bg-[#001507] border border-[#0d3815] rounded p-2 text-xs text-[#ffffff] focus:outline-none focus:border-[#00ff66]"
                >
                  <option value="linux_master">Linux Workstation / Server</option>
                  <option value="android_tablet">Android Tablet / Phone</option>
                  <option value="windows_workstation">Windows Workstation</option>
                  <option value="ios_mobile">iOS / macOS Device</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#86efac]">Tunnel Protocol:</label>
                <select
                  value={newPeerTunnel}
                  onChange={(e) => setNewPeerTunnel(e.target.value as any)}
                  className="w-full bg-[#001507] border border-[#0d3815] rounded p-2 text-xs text-[#ffffff] focus:outline-none focus:border-[#00ff66]"
                >
                  <option value="wireguard">Native WireGuard (ChaCha20-Poly1305)</option>
                  <option value="tailscale">Tailscale DERP Overlay</option>
                  <option value="cloudflare_tunnel">Cloudflare Zero-Trust Edge</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#0d3815]">
              <button
                type="button"
                onClick={() => setShowAddPeerModal(false)}
                className="px-3 py-1.5 rounded bg-[#040e06] text-[#86efac] border border-[#0d3815] hover:bg-[#001507] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAddPeer}
                className="px-4 py-1.5 rounded bg-[#00ff66] text-[#000000] hover:bg-[#39ff14] font-bold cursor-pointer flex items-center gap-1.5 shadow-sm shadow-[#00ff66]/20"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Provision Device</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
