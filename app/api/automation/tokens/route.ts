import { NextRequest, NextResponse } from "next/server";
import {
  MAX_PAYLOAD_BYTES,
  checkRateLimit,
  createScopedToken,
  listScopedTokensPublic,
  recordAudit,
  revokeScopedToken,
  verifyWebhookAuth,
} from "@/lib/automation-store";
import type { ScopedTokenRole } from "@/lib/automation-types";

export async function GET() {
  const tokens = listScopedTokensPublic();
  return NextResponse.json(
    { ok: true, count: tokens.length, tokens },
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
      { ok: false, error: auth.reason || "Unauthorized token creation." },
      { status: 401 }
    );
  }
  if (auth.role === "edge_agent" || auth.role === "mcp_client") {
    return NextResponse.json(
      { ok: false, error: "Scoped edge or MCP tokens cannot mint new tokens." },
      { status: 403 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  const label = typeof body.label === "string" ? body.label.trim() : "";
  if (!label) {
    return NextResponse.json(
      { ok: false, error: "Token 'label' is required." },
      { status: 400 }
    );
  }

  const validRoles: ScopedTokenRole[] = ["edge_agent", "mcp_client", "operator"];
  const role = validRoles.includes(body.role as ScopedTokenRole)
    ? (body.role as ScopedTokenRole)
    : "edge_agent";

  const allowedTools = Array.isArray(body.allowedTools)
    ? body.allowedTools.filter((t): t is string => typeof t === "string" && t.trim().length > 0)
    : [];

  const expiresInDays =
    typeof body.expiresInDays === "number" && Number.isFinite(body.expiresInDays)
      ? Math.max(0, Math.min(365, Math.round(body.expiresInDays)))
      : 30;

  const created = createScopedToken({
    label,
    role,
    allowedTools,
    expiresInDays: expiresInDays === 0 ? null : expiresInDays,
  });

  recordAudit({
    actor: auth.actor,
    source: "tokens_api",
    action: "token.create",
    target: created.record.id,
    status: "ok",
    detail: `Issued ${role} key '${created.record.label}' (${created.record.prefix}...).`,
  });

  return NextResponse.json(
    {
      ok: true,
      token: created.token,
      record: created.record,
      warning: "Copy this token now. Only its SHA-256 hash is stored on the server.",
    },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}

export async function DELETE(req: NextRequest) {
  const auth = verifyWebhookAuth(req, "");
  if (!auth.allowed) {
    return NextResponse.json(
      { ok: false, error: auth.reason || "Unauthorized token revocation." },
      { status: 401 }
    );
  }
  if (auth.role === "edge_agent" || auth.role === "mcp_client") {
    return NextResponse.json(
      { ok: false, error: "Scoped tokens cannot revoke tokens." },
      { status: 403 }
    );
  }
  const id = (req.nextUrl.searchParams.get("id") || "").trim();
  if (!id) {
    return NextResponse.json(
      { ok: false, error: "Query parameter 'id' is required." },
      { status: 400 }
    );
  }
  const revoked = revokeScopedToken(id);
  if (!revoked) {
    return NextResponse.json(
      { ok: false, error: "Token not found or already revoked." },
      { status: 404 }
    );
  }
  recordAudit({
    actor: auth.actor,
    source: "tokens_api",
    action: "token.revoke",
    target: id,
    status: "ok",
    detail: "Revoked scoped key.",
  });
  return NextResponse.json({ ok: true, revokedId: id }, { status: 200 });
}
