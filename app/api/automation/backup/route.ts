import { NextRequest, NextResponse } from "next/server";
import {
  MAX_PAYLOAD_BYTES,
  checkRateLimit,
  exportBackupSnapshot,
  importBackupSnapshot,
  recordAudit,
  verifyWebhookAuth,
} from "@/lib/automation-store";

export async function GET() {
  const snapshot = exportBackupSnapshot();
  return new NextResponse(JSON.stringify(snapshot, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": 'attachment; filename="runix-forge-backup.json"',
      "Cache-Control": "no-store",
    },
  });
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
  if (Buffer.byteLength(rawBody, "utf8") > MAX_PAYLOAD_BYTES * 2) {
    return NextResponse.json(
      { ok: false, error: "Backup file exceeds 128 KB limit." },
      { status: 413 }
    );
  }

  const auth = verifyWebhookAuth(req, rawBody);
  if (!auth.allowed) {
    return NextResponse.json(
      { ok: false, error: auth.reason || "Unauthorized backup restore." },
      { status: 401 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Backup must be valid JSON." }, { status: 400 });
  }

  const summary = importBackupSnapshot(body);
  recordAudit({
    actor: auth.actor,
    source: "backup_api",
    action: "backup.restore",
    target: "automation-state",
    status: "ok",
    detail: `Restored ${summary.nodesRestored} nodes, ${summary.playbooksRestored} playbooks, ${summary.jobsRestored} jobs.`,
  });

  return NextResponse.json({ ok: true, ...summary }, { status: 200 });
}
