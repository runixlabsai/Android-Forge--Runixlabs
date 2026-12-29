import { NextRequest, NextResponse } from "next/server";
import {
  MAX_PAYLOAD_BYTES,
  checkRateLimit,
  deletePlaybook,
  evaluateAllPlaybooks,
  listPlaybooks,
  recordAudit,
  upsertPlaybook,
  verifyWebhookAuth,
} from "@/lib/automation-store";
import type {
  PlaybookActionType,
  PlaybookMetric,
  PlaybookOperator,
} from "@/lib/automation-types";

export async function GET() {
  const playbooks = listPlaybooks();
  return NextResponse.json(
    { ok: true, count: playbooks.length, playbooks },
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
      { ok: false, error: auth.reason || "Unauthorized playbook request." },
      { status: 401 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  if (body.runNow === true) {
    const events = evaluateAllPlaybooks();
    return NextResponse.json({ ok: true, triggeredCount: events.length, events }, { status: 200 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) {
    return NextResponse.json(
      { ok: false, error: "Playbook 'name' is required." },
      { status: 400 }
    );
  }

  const validMetrics: PlaybookMetric[] = ["thermalC", "batteryPercent", "offlineSec"];
  const validOps: PlaybookOperator[] = [">=", "<="];
  const validActions: PlaybookActionType[] = ["enqueue_job", "alert_only", "webhook"];

  const metric = validMetrics.includes(body.metric as PlaybookMetric)
    ? (body.metric as PlaybookMetric)
    : "thermalC";
  const operator = validOps.includes(body.operator as PlaybookOperator)
    ? (body.operator as PlaybookOperator)
    : ">=";
  const actionType = validActions.includes(body.actionType as PlaybookActionType)
    ? (body.actionType as PlaybookActionType)
    : "enqueue_job";

  const threshold =
    typeof body.threshold === "number" && Number.isFinite(body.threshold)
      ? body.threshold
      : 44;

  const saved = upsertPlaybook({
    id: typeof body.id === "string" ? body.id : undefined,
    name,
    enabled: typeof body.enabled === "boolean" ? body.enabled : true,
    metric,
    operator,
    threshold,
    actionType,
    jobAction: typeof body.jobAction === "string" ? body.jobAction : "health_probe",
    jobPayload:
      body.jobPayload && typeof body.jobPayload === "object" && !Array.isArray(body.jobPayload)
        ? (body.jobPayload as Record<string, unknown>)
        : {},
    targetNodeId: typeof body.targetNodeId === "string" ? body.targetNodeId : "*",
    cooldownSec: typeof body.cooldownSec === "number" ? body.cooldownSec : 300,
  });

  recordAudit({
    actor: auth.actor,
    source: "playbooks_api",
    action: "playbook.upsert",
    target: saved.id,
    status: "ok",
    detail: `${saved.name} (${saved.metric} ${saved.operator} ${saved.threshold})`,
  });

  return NextResponse.json({ ok: true, playbook: saved }, { status: 200 });
}

export async function DELETE(req: NextRequest) {
  const auth = verifyWebhookAuth(req, "");
  if (!auth.allowed) {
    return NextResponse.json(
      { ok: false, error: auth.reason || "Unauthorized playbook delete." },
      { status: 401 }
    );
  }
  const id = (req.nextUrl.searchParams.get("id") || "").trim();
  if (!id) {
    return NextResponse.json(
      { ok: false, error: "Query parameter 'id' is required." },
      { status: 400 }
    );
  }
  const removed = deletePlaybook(id);
  if (!removed) {
    return NextResponse.json({ ok: false, error: "Playbook not found." }, { status: 404 });
  }
  recordAudit({
    actor: auth.actor,
    source: "playbooks_api",
    action: "playbook.delete",
    target: id,
    status: "ok",
    detail: "Removed playbook rule.",
  });
  return NextResponse.json({ ok: true, removedId: id }, { status: 200 });
}
