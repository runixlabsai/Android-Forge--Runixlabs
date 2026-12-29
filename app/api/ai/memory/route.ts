import { NextRequest, NextResponse } from "next/server";
import {
  MAX_PAYLOAD_BYTES,
  checkRateLimit,
  createAiMemoryWithMeta,
  deleteAiMemory,
  listAiMemories,
  pruneExpiredAiMemories,
  recordAudit,
  searchAiMemories,
  updateAiMemory,
  verifyWebhookAuth,
} from "@/lib/automation-store";
import type { AiMemoryCategory, AiMemorySource } from "@/lib/ai-memory-types";

const VALID_CATEGORIES: AiMemoryCategory[] = [
  "calibration",
  "troubleshooting",
  "governance",
  "incident",
  "preference",
  "hardware_baseline",
];

const VALID_SOURCES: AiMemorySource[] = [
  "manual",
  "ai_governance",
  "ai_calibration",
  "ai_troubleshooting",
  "guidance_bot",
  "mcp",
  "system",
];

export async function GET(req: NextRequest) {
  const categoryParam = req.nextUrl.searchParams.get("category")?.trim() as
    | AiMemoryCategory
    | undefined;
  const category =
    categoryParam && VALID_CATEGORIES.includes(categoryParam) ? categoryParam : undefined;
  const nodeId = req.nextUrl.searchParams.get("nodeId")?.trim() || undefined;
  const query = req.nextUrl.searchParams.get("q")?.trim() || "";
  const ranked = req.nextUrl.searchParams.get("ranked") === "1";
  const pinnedOnly = req.nextUrl.searchParams.get("pinned") === "1";
  const rawLimit = Number(req.nextUrl.searchParams.get("limit") || "100");
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(250, rawLimit)) : 100;

  const memories =
    ranked && query
      ? searchAiMemories(query, { category, nodeId, limit })
      : listAiMemories({ category, nodeId, pinnedOnly, query, limit });

  return NextResponse.json(
    {
      ok: true,
      count: memories.length,
      memories,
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

  const title = typeof body.title === "string" ? body.title.trim() : "";
  const content = typeof body.content === "string" ? body.content.trim() : "";
  if (!title || !content) {
    return NextResponse.json(
      { ok: false, error: "Both 'title' and 'content' are required." },
      { status: 400 }
    );
  }

  const category = VALID_CATEGORIES.includes(body.category as AiMemoryCategory)
    ? (body.category as AiMemoryCategory)
    : "troubleshooting";
  const source = VALID_SOURCES.includes(body.source as AiMemorySource)
    ? (body.source as AiMemorySource)
    : "manual";

  const expiresAt =
    typeof body.expiresAt === "string" && body.expiresAt.trim()
      ? body.expiresAt.trim()
      : typeof body.ttlDays === "number" && body.ttlDays > 0
      ? new Date(Date.now() + Math.min(3650, body.ttlDays) * 86_400_000).toISOString()
      : null;

  const { memory, deduplicated } = createAiMemoryWithMeta({
    category,
    title,
    content,
    tags: Array.isArray(body.tags)
      ? body.tags.filter((t): t is string => typeof t === "string")
      : typeof body.tags === "string"
      ? body.tags.split(",")
      : [],
    nodeId: typeof body.nodeId === "string" && body.nodeId.trim() ? body.nodeId.trim() : null,
    pinned: Boolean(body.pinned),
    confidence: typeof body.confidence === "number" ? body.confidence : null,
    source,
    expiresAt,
  });

  recordAudit({
    actor: auth.actor,
    source: "ai_memory_api",
    action: deduplicated ? "memory.dedup_merge" : "memory.create",
    target: memory.id,
    status: "ok",
    detail: `[${memory.category}] ${memory.title}${deduplicated ? " (merged duplicate)" : ""}`,
  });

  return NextResponse.json(
    { ok: true, memory, deduplicated },
    { status: deduplicated ? 200 : 201 }
  );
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

  const id = typeof body.id === "string" ? body.id.trim() : "";
  if (!id) {
    return NextResponse.json({ ok: false, error: "'id' is required." }, { status: 400 });
  }

  const updated = updateAiMemory(id, {
    category: VALID_CATEGORIES.includes(body.category as AiMemoryCategory)
      ? (body.category as AiMemoryCategory)
      : undefined,
    title: typeof body.title === "string" ? body.title : undefined,
    content: typeof body.content === "string" ? body.content : undefined,
    tags: Array.isArray(body.tags)
      ? body.tags.filter((t): t is string => typeof t === "string")
      : typeof body.tags === "string"
      ? body.tags.split(",")
      : undefined,
    nodeId:
      body.nodeId === null || typeof body.nodeId === "string" ? body.nodeId : undefined,
    pinned: typeof body.pinned === "boolean" ? body.pinned : undefined,
    confidence:
      body.confidence === null || typeof body.confidence === "number"
        ? body.confidence
        : undefined,
  });

  if (!updated) {
    return NextResponse.json({ ok: false, error: "Memory entry not found." }, { status: 404 });
  }

  recordAudit({
    actor: auth.actor,
    source: "ai_memory_api",
    action: "memory.update",
    target: updated.id,
    status: "ok",
    detail: `Updated '${updated.title}' (pinned=${updated.pinned}).`,
  });

  return NextResponse.json({ ok: true, memory: updated }, { status: 200 });
}

export async function DELETE(req: NextRequest) {
  const auth = verifyWebhookAuth(req, "");
  if (!auth.allowed) {
    return NextResponse.json(
      { ok: false, error: auth.reason || "Unauthorized." },
      { status: 401 }
    );
  }

  if (req.nextUrl.searchParams.get("prune") === "1") {
    const rawDays = Number(req.nextUrl.searchParams.get("maxAgeDays") || "90");
    const maxAgeDays = Number.isFinite(rawDays) ? Math.max(1, Math.min(3650, rawDays)) : 90;
    const result = pruneExpiredAiMemories(maxAgeDays);
    recordAudit({
      actor: auth.actor,
      source: "ai_memory_api",
      action: "memory.prune",
      target: "ai_memories",
      status: "ok",
      detail: `Pruned ${result.removedCount} expired/stale unpinned memories (maxAgeDays=${maxAgeDays}).`,
    });
    return NextResponse.json({ ok: true, ...result }, { status: 200 });
  }

  const id = (req.nextUrl.searchParams.get("id") || "").trim();
  if (!id) {
    return NextResponse.json(
      { ok: false, error: "Query parameter 'id' (or 'prune=1') is required." },
      { status: 400 }
    );
  }
  const removed = deleteAiMemory(id);
  if (!removed) {
    return NextResponse.json({ ok: false, error: "Memory entry not found." }, { status: 404 });
  }

  recordAudit({
    actor: auth.actor,
    source: "ai_memory_api",
    action: "memory.delete",
    target: id,
    status: "ok",
    detail: "Deleted persistent memory entry.",
  });

  return NextResponse.json({ ok: true, removedId: id }, { status: 200 });
}
