import { NextRequest, NextResponse } from "next/server";
import {
  MAX_PAYLOAD_BYTES,
  checkRateLimit,
  getAuthMode,
  listFleetNodes,
  upsertFleetNode,
  verifyWebhookAuth,
} from "@/lib/automation-store";
import {
  buildTailscaleServeCommands,
  generateTailscaleAclPolicy,
  isTailscaleIp,
  parseTailscaleStatusJson,
  sanitizeTailnetName,
} from "@/lib/tailscale";

function mapOsToPlatform(os: string): "termux_arm64" | "android_adb" | "ubuntu_x86_64" | "other" {
  const lower = os.toLowerCase();
  if (lower.includes("android")) return "termux_arm64";
  if (lower.includes("linux")) return "ubuntu_x86_64";
  return "other";
}

function mapOsToArch(os: string): string {
  const lower = os.toLowerCase();
  if (lower.includes("android") || lower.includes("ios")) return "aarch64";
  if (lower.includes("linux") || lower.includes("windows")) return "x86_64";
  return "unknown";
}

export async function GET(req: NextRequest) {
  const nodes = listFleetNodes();
  const tailnetNodes = nodes.filter((n) => Boolean(n.tailscaleIp));
  const configuredTailnet = sanitizeTailnetName(process.env.TAILSCALE_TAILNET);
  const hostParam = sanitizeTailnetName(req.nextUrl.searchParams.get("host"));
  const effectiveHost = hostParam || configuredTailnet || "runix-hub.tailnet-name.ts.net";

  return NextResponse.json(
    {
      ok: true,
      configuredTailnet: configuredTailnet || null,
      tailnetCallbacksEnabled: process.env.RUNIX_ALLOW_TAILNET_CALLBACKS === "1",
      authMode: getAuthMode(),
      tailnetNodesCount: tailnetNodes.length,
      tailnetNodes,
      commands: buildTailscaleServeCommands(3000, 7681, effectiveHost),
      aclPolicy: JSON.parse(generateTailscaleAclPolicy()),
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  const rate = checkRateLimit(req);
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: `Rate limit exceeded. Retry in ${rate.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  let rawBody = "";
  try {
    rawBody = await req.text();
  } catch {
    return NextResponse.json({ ok: false, error: "Unable to read request body." }, { status: 400 });
  }

  if (Buffer.byteLength(rawBody, "utf8") > MAX_PAYLOAD_BYTES) {
    return NextResponse.json({ ok: false, error: "Payload exceeds 64 KB limit." }, { status: 413 });
  }

  const auth = verifyWebhookAuth(req, rawBody);
  if (!auth.allowed) {
    return NextResponse.json(
      { ok: false, error: auth.reason || "Unauthorized Tailscale sync request." },
      { status: 401 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  // Case 1: Bulk import from `tailscale status --json`
  if (body.statusJson !== undefined) {
    try {
      const rawText =
        typeof body.statusJson === "string"
          ? body.statusJson
          : JSON.stringify(body.statusJson);
      const snapshot = parseTailscaleStatusJson(rawText);
      const autoSync = body.autoSyncFleet !== false;
      const existingById = new Map(listFleetNodes().map((n) => [n.id, n]));
      let syncedCount = 0;

      if (autoSync) {
        for (const peer of snapshot.peers) {
          const prev = existingById.get(peer.id);
          upsertFleetNode({
            id: peer.id,
            name: prev?.name || peer.hostname,
            platform: prev?.platform || mapOsToPlatform(peer.os),
            arch: prev?.arch || mapOsToArch(peer.os),
            batteryPercent: prev?.batteryPercent ?? null,
            thermalC: prev?.thermalC ?? null,
            wakeLock: prev?.wakeLock ?? null,
            wireguardHandshakeSec: peer.online ? 0 : prev?.wireguardHandshakeSec ?? null,
            tailscaleIp: peer.tailscaleIp,
            tailscaleHostname: peer.dnsName || peer.hostname,
            tailnetOnline: peer.online,
            tags: peer.tags.length > 0 ? peer.tags : prev?.tags || [],
            lastSource: "tailscale_status_sync",
            lastSeen: new Date().toISOString(),
          });
          syncedCount++;
        }
      }

      return NextResponse.json(
        {
          ok: true,
          snapshot,
          syncedCount,
        },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    } catch {
      return NextResponse.json(
        { ok: false, error: "Could not parse tailscale status JSON." },
        { status: 400 }
      );
    }
  }

  // Case 2: Manual peer link/update
  const rawIp = typeof body.tailscaleIp === "string" ? body.tailscaleIp.trim() : "";
  if (!isTailscaleIp(rawIp)) {
    return NextResponse.json(
      { ok: false, error: "tailscaleIp must be a valid Tailscale address in 100.64.0.0/10 or fd7a:115c:a1e0::/48." },
      { status: 400 }
    );
  }

  const rawId = typeof body.id === "string" ? body.id.trim() : "";
  const safeId = rawId.replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 64) || `ts-${rawIp.replace(/[^0-9]/g, "-")}`;
  const existing = listFleetNodes().find((n) => n.id === safeId);

  const node = upsertFleetNode({
    id: safeId,
    name:
      (typeof body.name === "string" && body.name.trim().slice(0, 80)) ||
      existing?.name ||
      safeId,
    platform:
      body.platform === "termux_arm64" ||
      body.platform === "android_adb" ||
      body.platform === "ubuntu_x86_64"
        ? body.platform
        : existing?.platform || "termux_arm64",
    arch:
      (typeof body.arch === "string" && body.arch.trim().slice(0, 24)) ||
      existing?.arch ||
      "aarch64",
    batteryPercent: existing?.batteryPercent ?? null,
    thermalC: existing?.thermalC ?? null,
    wakeLock: existing?.wakeLock ?? null,
    wireguardHandshakeSec: 0,
    tailscaleIp: rawIp,
    tailscaleHostname:
      (typeof body.tailscaleHostname === "string" && body.tailscaleHostname.trim().slice(0, 120)) ||
      existing?.tailscaleHostname ||
      null,
    tailnetOnline: typeof body.tailnetOnline === "boolean" ? body.tailnetOnline : true,
    tags: Array.isArray(body.tags)
      ? body.tags.filter((t): t is string => typeof t === "string").slice(0, 8)
      : existing?.tags || [],
    lastSource: "tailscale_manual",
    lastSeen: new Date().toISOString(),
  });

  return NextResponse.json({ ok: true, node }, { status: 200 });
}
