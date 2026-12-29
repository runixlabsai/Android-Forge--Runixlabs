import { NextResponse } from "next/server";
import { checkStoreHealth, getAuthMode } from "@/lib/automation-store";

export async function GET() {
  const health = checkStoreHealth();
  return NextResponse.json(
    {
      ok: true,
      service: "runix-forge",
      version: "2.4.0",
      storageMode: health.stats.storageMode,
      storageWritable: health.storageWritable,
      latencyMs: health.latencyMs,
      authMode: getAuthMode(),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      vapidConfigured: Boolean(
        process.env.VAPID_PUBLIC_KEY?.trim() && process.env.VAPID_PRIVATE_KEY?.trim()
      ),
      stats: {
        ledgerEntries: health.stats.ledgerEntries,
        historyCount: health.stats.historyCount,
        nodesCount: health.stats.nodesCount,
        jobsCount: health.stats.jobsCount,
        queuedJobsCount: health.stats.queuedJobsCount,
        playbooksCount: health.stats.playbooksCount,
        activeTokensCount: health.stats.activeTokensCount,
        pendingApprovalsCount: health.stats.pendingApprovalsCount,
        auditCount: health.stats.auditCount,
      },
      timestamp: new Date().toISOString(),
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
