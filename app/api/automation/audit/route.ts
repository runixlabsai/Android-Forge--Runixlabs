import { NextRequest, NextResponse } from "next/server";
import { listAuditLogs } from "@/lib/automation-store";

export async function GET(req: NextRequest) {
  const rawLimit = Number(req.nextUrl.searchParams.get("limit") || "100");
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(300, rawLimit)) : 100;
  const actionFilter = req.nextUrl.searchParams.get("action")?.trim().toLowerCase() || "";
  const logs = listAuditLogs(limit).filter((entry) => {
    if (!actionFilter) return true;
    return (
      entry.action.toLowerCase().includes(actionFilter) ||
      entry.actor.toLowerCase().includes(actionFilter) ||
      entry.target.toLowerCase().includes(actionFilter)
    );
  });

  return NextResponse.json(
    { ok: true, count: logs.length, logs },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
