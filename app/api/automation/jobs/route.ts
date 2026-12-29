import { NextRequest, NextResponse } from "next/server";
import {
  MAX_PAYLOAD_BYTES,
  checkRateLimit,
  claimNextAgentJob,
  enqueueAgentJob,
  listAgentJobs,
  recordAudit,
  updateAgentJobResult,
  verifyWebhookAuth,
} from "@/lib/automation-store";
import type { AgentJobStatus } from "@/lib/automation-types";

const VALID_STATUSES: AgentJobStatus[] = [
  "queued",
  "running",
  "completed",
  "failed",
  "dead_letter",
];

export async function GET(req: NextRequest) {
  const nodeId = req.nextUrl.searchParams.get("nodeId")?.trim() || undefined;
  const claim = req.nextUrl.searchParams.get("claim") === "1";
  const statusParam = req.nextUrl.searchParams.get("status")?.trim() as AgentJobStatus | undefined;
  const statusFilter =
    statusParam && VALID_STATUSES.includes(statusParam) ? statusParam : undefined;

  if (claim) {
    const auth = verifyWebhookAuth(req, "");
    if (!auth.allowed) {
      return NextResponse.json(
        { ok: false, error: auth.reason || "Unauthorized job claim." },
        { status: 401 }
      );
    }
    const targetNode = nodeId || "*";
    const job = claimNextAgentJob(targetNode);
    if (job) {
      recordAudit({
        actor: auth.actor,
        source: req.headers.get("x-runix-source") || "agent_poll",
        action: "job.claim",
        target: `${job.id} (${targetNode})`,
        status: "ok",
        detail: `Claimed action '${job.action}' attempt ${job.attempts}/${job.maxAttempts}.`,
      });
    }
    return NextResponse.json(
      { ok: true, claimed: Boolean(job), job },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  const jobs = listAgentJobs({ nodeId, status: statusFilter, limit: 100 });
  return NextResponse.json(
    { ok: true, count: jobs.length, jobs },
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
      { ok: false, error: auth.reason || "Unauthorized job enqueue." },
      { status: 401 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  const action = typeof body.action === "string" ? body.action.trim() : "";
  if (!action || !/^[a-zA-Z0-9._-]{2,64}$/.test(action)) {
    return NextResponse.json(
      { ok: false, error: "A valid alphanumeric 'action' (2..64 chars) is required." },
      { status: 400 }
    );
  }

  const rawNodeId = typeof body.nodeId === "string" ? body.nodeId.trim() : "*";
  const nodeId = rawNodeId === "*" ? "*" : rawNodeId.replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 64) || "*";
  const payload =
    body.payload && typeof body.payload === "object" && !Array.isArray(body.payload)
      ? (body.payload as Record<string, unknown>)
      : {};

  const job = enqueueAgentJob({
    nodeId,
    action,
    payload,
    maxAttempts: typeof body.maxAttempts === "number" ? body.maxAttempts : 3,
    source:
      typeof body.source === "string" && body.source.trim()
        ? body.source.trim().slice(0, 64)
        : auth.actor,
  });

  recordAudit({
    actor: auth.actor,
    source: job.source,
    action: "job.enqueue",
    target: `${job.id} (${job.nodeId})`,
    status: "ok",
    detail: `Queued '${job.action}'.`,
  });

  return NextResponse.json({ ok: true, job }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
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
      { ok: false, error: auth.reason || "Unauthorized job update." },
      { status: 401 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  const id = typeof body.id === "string" ? body.id.trim() : "";
  const rawStatus = typeof body.status === "string" ? (body.status.trim() as AgentJobStatus) : "completed";
  if (!id || !VALID_STATUSES.includes(rawStatus)) {
    return NextResponse.json(
      { ok: false, error: "Valid 'id' and 'status' are required." },
      { status: 400 }
    );
  }

  const updated = updateAgentJobResult(id, {
    status: rawStatus,
    stdout: typeof body.stdout === "string" ? body.stdout : undefined,
    exitCode:
      typeof body.exitCode === "number" || body.exitCode === null ? body.exitCode : undefined,
    digest: typeof body.digest === "string" || body.digest === null ? body.digest : undefined,
  });

  if (!updated) {
    return NextResponse.json({ ok: false, error: "Job not found." }, { status: 404 });
  }

  recordAudit({
    actor: auth.actor,
    source: req.headers.get("x-runix-source") || "agent_report",
    action: `job.${updated.status}`,
    target: updated.id,
    status: updated.status === "dead_letter" ? "error" : "ok",
    detail: `Exit code: ${updated.exitCode ?? "n/a"}.`,
  });

  return NextResponse.json({ ok: true, job: updated }, { status: 200 });
}
