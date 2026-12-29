import { NextRequest, NextResponse } from "next/server";
import {
  MAX_PAYLOAD_BYTES,
  checkRateLimit,
  deleteFleetNode,
  evaluatePlaybooksForNode,
  listAlertRules,
  listFleetNodes,
  recordAudit,
  sendAlertWebhookIfDue,
  upsertFleetNode,
  verifyWebhookAuth,
  type FleetNodeRecord,
} from "@/lib/automation-store";
import { isTailscaleIp } from "@/lib/tailscale";

export async function GET() {
  const nodes = listFleetNodes();
  return NextResponse.json({
    ok: true,
    count: nodes.length,
    nodes,
  });
}

export async function POST(req: NextRequest) {
  const rate = checkRateLimit(req);
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  const rawBody = await req.text();
  if (Buffer.byteLength(rawBody, "utf8") > MAX_PAYLOAD_BYTES) {
    return NextResponse.json(
      { ok: false, error: "Payload exceeds 64 KB limit." },
      { status: 413 }
    );
  }

  const auth = verifyWebhookAuth(req, rawBody);
  if (!auth.allowed) {
    return NextResponse.json(
      { ok: false, error: auth.reason || "Unauthorized." },
      { status: 401 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  const rawId = typeof body.id === "string" ? body.id.trim() : "";
  const safeId = rawId.replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 64);
  if (!safeId) {
    return NextResponse.json(
      { ok: false, error: "A valid alphanumeric node 'id' is required." },
      { status: 400 }
    );
  }

  const validPlatforms: FleetNodeRecord["platform"][] = [
    "termux_arm64",
    "android_adb",
    "ubuntu_x86_64",
    "other",
  ];
  const rawPlatform = typeof body.platform === "string" ? body.platform : "termux_arm64";
  const platform = validPlatforms.includes(rawPlatform as FleetNodeRecord["platform"])
    ? (rawPlatform as FleetNodeRecord["platform"])
    : "other";

  const clampNum = (val: unknown, min: number, max: number): number | null => {
    if (typeof val !== "number" || !Number.isFinite(val)) return null;
    return Math.min(max, Math.max(min, val));
  };

  const rawTailscaleIp =
    typeof body.tailscaleIp === "string" && body.tailscaleIp.trim()
      ? body.tailscaleIp.trim()
      : null;
  const tailscaleIp = rawTailscaleIp && isTailscaleIp(rawTailscaleIp) ? rawTailscaleIp : null;

  const record: FleetNodeRecord = {
    id: safeId,
    name:
      typeof body.name === "string" && body.name.trim()
        ? body.name.trim().slice(0, 80)
        : safeId,
    platform,
    arch:
      typeof body.arch === "string" && body.arch.trim()
        ? body.arch.trim().slice(0, 24)
        : "aarch64",
    batteryPercent: clampNum(body.batteryPercent, 0, 100),
    thermalC: clampNum(body.thermalC, -10, 120),
    wakeLock: typeof body.wakeLock === "boolean" ? body.wakeLock : null,
    wireguardHandshakeSec: clampNum(body.wireguardHandshakeSec, 0, 86400),
    tailscaleIp,
    tailscaleHostname:
      typeof body.tailscaleHostname === "string" && body.tailscaleHostname.trim()
        ? body.tailscaleHostname.trim().slice(0, 120)
        : null,
    tailnetOnline: typeof body.tailnetOnline === "boolean" ? body.tailnetOnline : null,
    tags: Array.isArray(body.tags)
      ? body.tags.filter((t): t is string => typeof t === "string").slice(0, 8)
      : undefined,
    lastSource:
      typeof body.source === "string" && body.source.trim()
        ? body.source.trim().slice(0, 48)
        : req.headers.get("x-runix-source")?.slice(0, 48) || "agent",
    lastSeen: new Date().toISOString(),
  };

  const saved = upsertFleetNode(record);
  const triggeredPlaybooks = evaluatePlaybooksForNode(saved);
  recordAudit({
    actor: auth.actor,
    source: saved.lastSource,
    action: "node.heartbeat",
    target: saved.id,
    status: "ok",
    detail: `temp=${saved.thermalC ?? "n/a"}°C bat=${saved.batteryPercent ?? "n/a"}%`,
  });

  const rules = listAlertRules();
  let alertWebhookStatus: string | undefined;
  if (rules.enabled && rules.webhookUrl) {
    if (saved.thermalC !== null && saved.thermalC >= rules.thermalWarningC) {
      alertWebhookStatus = await sendAlertWebhookIfDue(`thermal:${saved.id}`, {
        kind: "thermal",
        severity: saved.thermalC >= rules.thermalCriticalC ? "critical" : "warning",
        nodeId: saved.id,
        nodeName: saved.name,
        message: `${saved.name} thermal reading ${saved.thermalC.toFixed(1)}°C (threshold ${rules.thermalWarningC}°C).`,
      });
    } else if (
      saved.batteryPercent !== null &&
      saved.platform !== "ubuntu_x86_64" &&
      saved.batteryPercent <= rules.batteryLowPercent
    ) {
      alertWebhookStatus = await sendAlertWebhookIfDue(`battery:${saved.id}`, {
        kind: "battery",
        severity: saved.batteryPercent <= 10 ? "critical" : "warning",
        nodeId: saved.id,
        nodeName: saved.name,
        message: `${saved.name} battery low at ${saved.batteryPercent}%.`,
      });
    }
  }

  return NextResponse.json({
    ok: true,
    node: saved,
    triggeredPlaybooks,
    ...(alertWebhookStatus ? { alertWebhookStatus } : {}),
  });
}

export async function DELETE(req: NextRequest) {
  const auth = verifyWebhookAuth(req, "");
  if (!auth.allowed) {
    return NextResponse.json(
      { ok: false, error: auth.reason || "Unauthorized." },
      { status: 401 }
    );
  }
  const id = (req.nextUrl.searchParams.get("id") || "").trim();
  if (!id) {
    return NextResponse.json({ ok: false, error: "Query parameter 'id' is required." }, { status: 400 });
  }
  const removed = deleteFleetNode(id);
  if (!removed) {
    return NextResponse.json({ ok: false, error: "Node not found." }, { status: 404 });
  }
  recordAudit({
    actor: auth.actor,
    source: "nodes_api",
    action: "node.delete",
    target: id,
    status: "ok",
    detail: "Removed fleet node.",
  });
  return NextResponse.json({ ok: true, removedId: id });
}
