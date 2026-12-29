import { NextRequest, NextResponse } from "next/server";
import {
  MAX_PAYLOAD_BYTES,
  checkRateLimit,
  listAlertRules,
  listFleetNodes,
  listPushSubscriptions,
  recordAudit,
  removePushSubscription,
  savePushSubscription,
  sendAlertWebhookIfDue,
  updateAlertRules,
  validateOutboundCallbackUrl,
  verifyWebhookAuth,
} from "@/lib/automation-store";
import { evaluateFleetAlerts } from "@/lib/mcp-server";
import { sendVapidTickleToSubscriptions } from "@/lib/web-push";

export async function GET() {
  const nodes = listFleetNodes();
  const rules = listAlertRules();
  const subscriptions = listPushSubscriptions();
  const activeAlerts = rules.enabled ? evaluateFleetAlerts(nodes, rules) : [];
  const vapidPublicKey = process.env.VAPID_PUBLIC_KEY?.trim() || null;

  return NextResponse.json(
    {
      ok: true,
      vapidConfigured: Boolean(vapidPublicKey && process.env.VAPID_PRIVATE_KEY?.trim()),
      vapidPublicKey,
      subscriptionsCount: subscriptions.length,
      rules,
      activeAlerts,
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
      { ok: false, error: auth.reason || "Unauthorized alerts request." },
      { status: 401 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  if (body.rules && typeof body.rules === "object" && !Array.isArray(body.rules)) {
    const patch = body.rules as Record<string, unknown>;
    if (typeof patch.webhookUrl === "string" && patch.webhookUrl.trim()) {
      if (!validateOutboundCallbackUrl(patch.webhookUrl)) {
        return NextResponse.json(
          {
            ok: false,
            error:
              "Webhook URL must be a valid public HTTPS/HTTP endpoint (or tailnet host when RUNIX_ALLOW_TAILNET_CALLBACKS=1).",
          },
          { status: 400 }
        );
      }
    }
    const updated = updateAlertRules({
      enabled: typeof patch.enabled === "boolean" ? patch.enabled : undefined,
      thermalWarningC:
        typeof patch.thermalWarningC === "number" ? patch.thermalWarningC : undefined,
      thermalCriticalC:
        typeof patch.thermalCriticalC === "number" ? patch.thermalCriticalC : undefined,
      batteryLowPercent:
        typeof patch.batteryLowPercent === "number" ? patch.batteryLowPercent : undefined,
      offlineTimeoutSec:
        typeof patch.offlineTimeoutSec === "number" ? patch.offlineTimeoutSec : undefined,
      cooldownSec:
        typeof patch.cooldownSec === "number" ? patch.cooldownSec : undefined,
      webhookUrl:
        patch.webhookUrl === null || typeof patch.webhookUrl === "string"
          ? patch.webhookUrl
          : undefined,
    });
    recordAudit({
      actor: auth.actor,
      source: "alerts_api",
      action: "alerts.update_rules",
      target: "alert_rules",
      status: "ok",
      detail: `enabled=${updated.enabled} cooldown=${updated.cooldownSec}s webhook=${updated.webhookUrl ? "configured" : "none"}`,
    });
    const activeAlerts = updated.enabled ? evaluateFleetAlerts(listFleetNodes(), updated) : [];
    return NextResponse.json({ ok: true, rules: updated, activeAlerts }, { status: 200 });
  }

  if (body.testWebhook === true) {
    const status = await sendAlertWebhookIfDue(
      "test:manual",
      {
        kind: "test",
        severity: "info",
        message: "Runix Forge outbound alert webhook verification ping.",
      },
      true
    );
    recordAudit({
      actor: auth.actor,
      source: "alerts_api",
      action: "alerts.test_webhook",
      target: "webhook",
      status: status === "sent" ? "ok" : "error",
      detail: `Delivery status: ${status}`,
    });
    return NextResponse.json({ ok: status === "sent", status }, { status: 200 });
  }

  if (body.subscription && typeof body.subscription === "object") {
    const sub = body.subscription as Record<string, unknown>;
    const endpoint = typeof sub.endpoint === "string" ? sub.endpoint.trim() : "";
    const keys =
      sub.keys && typeof sub.keys === "object" ? (sub.keys as Record<string, unknown>) : null;
    const p256dh = keys && typeof keys.p256dh === "string" ? keys.p256dh.trim() : "";
    const authKey = keys && typeof keys.auth === "string" ? keys.auth.trim() : "";

    if (!endpoint.startsWith("https://") || !p256dh || !authKey) {
      return NextResponse.json(
        { ok: false, error: "Valid HTTPS Web Push subscription with keys is required." },
        { status: 400 }
      );
    }

    const subscriptionsCount = savePushSubscription({
      endpoint: endpoint.slice(0, 512),
      keys: {
        p256dh: p256dh.slice(0, 256),
        auth: authKey.slice(0, 128),
      },
      createdAt: new Date().toISOString(),
    });
    return NextResponse.json({ ok: true, subscriptionsCount }, { status: 200 });
  }

  if (typeof body.unsubscribeEndpoint === "string" && body.unsubscribeEndpoint.trim()) {
    const removed = removePushSubscription(body.unsubscribeEndpoint.trim());
    return NextResponse.json({ ok: true, removed }, { status: 200 });
  }

  if (body.testPush === true) {
    const subs = listPushSubscriptions();
    if (subs.length === 0) {
      return NextResponse.json(
        { ok: false, error: "No Web Push subscriptions registered yet." },
        { status: 400 }
      );
    }
    const delivery = await sendVapidTickleToSubscriptions(subs, "high");
    for (const expired of delivery.expiredEndpoints) {
      removePushSubscription(expired);
    }
    recordAudit({
      actor: auth.actor,
      source: "alerts_api",
      action: "alerts.test_push",
      target: "web_push",
      status: delivery.sent > 0 ? "ok" : "error",
      detail: `sent=${delivery.sent} failed=${delivery.failed} pruned=${delivery.expiredEndpoints.length}`,
    });
    return NextResponse.json(
      { ok: delivery.sent > 0, ...delivery, remainingSubscriptions: listPushSubscriptions().length },
      { status: delivery.sent > 0 || delivery.errors.length === 0 ? 200 : 502 }
    );
  }

  return NextResponse.json(
    { ok: false, error: "Specify rules, subscription, unsubscribeEndpoint, testWebhook, or testPush." },
    { status: 400 }
  );
}
