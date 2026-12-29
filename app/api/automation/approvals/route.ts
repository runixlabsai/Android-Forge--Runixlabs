import { NextRequest, NextResponse } from "next/server";
import {
  MAX_PAYLOAD_BYTES,
  checkRateLimit,
  listPendingApprovals,
  recordAudit,
  resolveApprovalRequest,
  verifyWebhookAuth,
} from "@/lib/automation-store";
import { executeMcpTool } from "@/lib/mcp-server";

function getRequestOrigin(req: NextRequest): string {
  const proto = req.headers.get("x-forwarded-proto") || "https";
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || "127.0.0.1:3000";
  return `${proto}://${host}`;
}

export async function GET() {
  const approvals = listPendingApprovals();
  return NextResponse.json(
    {
      ok: true,
      pendingCount: approvals.filter((a) => a.status === "pending").length,
      approvals,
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
      { ok: false, error: auth.reason || "Unauthorized approval action." },
      { status: 401 }
    );
  }
  if (auth.role === "edge_agent" || auth.role === "mcp_client") {
    return NextResponse.json(
      { ok: false, error: "Only operators or the console can approve gated MCP calls." },
      { status: 403 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  const id = typeof body.id === "string" ? body.id.trim() : "";
  const decision = body.decision === "approve" ? "approved" : body.decision === "reject" ? "rejected" : null;
  if (!id || !decision) {
    return NextResponse.json(
      { ok: false, error: "'id' and decision ('approve' | 'reject') are required." },
      { status: 400 }
    );
  }

  const existing = listPendingApprovals().find((a) => a.id === id);
  if (!existing || existing.status !== "pending") {
    return NextResponse.json(
      { ok: false, error: "Pending approval request not found." },
      { status: 404 }
    );
  }

  let resultText = "Rejected by operator.";
  if (decision === "approved") {
    const execResult = executeMcpTool(
      existing.toolName,
      existing.arguments,
      getRequestOrigin(req)
    );
    resultText = execResult.content.map((c) => c.text).join("\n");
  }

  const updated = resolveApprovalRequest(id, decision, resultText);
  recordAudit({
    actor: auth.actor,
    source: "approvals_api",
    action: `approval.${decision}`,
    target: `${existing.id} (${existing.toolName})`,
    status: decision === "approved" ? "ok" : "denied",
    detail: `Requested by ${existing.requestedBy}.`,
  });

  return NextResponse.json({ ok: true, approval: updated }, { status: 200 });
}
