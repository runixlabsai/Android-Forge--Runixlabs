import { NextRequest, NextResponse } from "next/server";
import {
  MAX_PAYLOAD_BYTES,
  checkRateLimit,
  formatMemoriesForPrompt,
  getAiGovernancePolicy,
  listAgentJobs,
  listAlertRules,
  listAuditLogs,
  listFleetNodes,
  recordAudit,
  searchAiMemories,
  verifyWebhookAuth,
} from "@/lib/automation-store";
import {
  DEFAULT_GEMINI_MODEL,
  classifyGeminiError,
  getServerGeminiClient,
} from "@/lib/gemini-client";
import { evaluateFleetAlerts } from "@/lib/mcp-server";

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

  const symptoms = typeof body.symptoms === "string" ? body.symptoms.trim() : "";
  const logs = typeof body.logs === "string" ? body.logs.trim().slice(0, 12000) : "";
  const nodeId = typeof body.nodeId === "string" && body.nodeId.trim() ? body.nodeId.trim() : null;
  const includeMemory = body.includeMemory !== false;
  const includeFleet = body.includeFleet !== false;
  const includeJobs = body.includeJobs !== false;
  const includeAudit = body.includeAudit !== false;

  if (!symptoms && !logs) {
    return NextResponse.json(
      { ok: false, error: "Provide problem 'symptoms' or paste error 'logs' to troubleshoot." },
      { status: 400 }
    );
  }

  const policy = getAiGovernancePolicy();
  const memories = includeMemory
    ? searchAiMemories(`${symptoms} ${logs.slice(0, 400)}`, {
        nodeId,
        limit: policy.maxContextMemories,
      })
    : [];

  const nodes = includeFleet ? listFleetNodes() : [];
  const selectedNode = nodeId ? nodes.find((n) => n.id === nodeId) : undefined;
  const activeAlerts = includeFleet
    ? (() => {
        const rules = listAlertRules();
        return rules.enabled ? evaluateFleetAlerts(nodes, rules) : [];
      })()
    : [];
  const recentJobs = includeJobs
    ? listAgentJobs({ nodeId: nodeId || undefined, limit: 15 }).filter(
        (j) => j.status === "failed" || j.status === "dead_letter" || j.status === "running"
      )
    : [];
  const errorAudit = includeAudit
    ? listAuditLogs(40).filter((e) => e.status === "error" || e.status === "denied").slice(0, 12)
    : [];

  let ai;
  try {
    ai = getServerGeminiClient();
  } catch (err) {
    const info = classifyGeminiError(err);
    return NextResponse.json(
      { ok: false, error: info.message, code: info.code },
      { status: info.status }
    );
  }

  const systemInstruction = `You are Runix Forge AI Troubleshooting Engine for bare-metal Android Termux (ARM64), Ubuntu Linux (x86_64), Tailscale/WireGuard meshes, and MCP automation pipelines.
Respond concisely in clean markdown with:
1. **Likely Root Cause** (grounded strictly in supplied logs, telemetry, and persistent memory)
2. **Evidence Matched** (explicitly reference recalled memory items if relevant)
3. **Ordered Diagnostic & Fix Commands** (copy-pasteable POSIX/Termux/Linux commands using $PREFIX and $HOME, strictly idempotent)
4. **Verification Check** (exact command confirming recovery)
5. **Memory Entry Recommendation** (1 short sentence worth storing if this issue recurs)`;

  const input = [
    `Target Node: ${selectedNode ? `${selectedNode.name} (${selectedNode.id})` : nodeId || "Fleet-wide"}`,
    `Reported Symptoms: ${symptoms || "(see logs below)"}`,
    logs ? `\nPasted Logs / Output:\n\`\`\`\n${logs}\n\`\`\`` : "",
    includeMemory ? `\nPersistent AI Memory Context:\n${formatMemoriesForPrompt(memories)}` : "",
    includeFleet
      ? `\nFleet Snapshot:\n${JSON.stringify(
          (selectedNode ? [selectedNode] : nodes).map((n) => ({
            id: n.id,
            platform: n.platform,
            thermalC: n.thermalC,
            batteryPercent: n.batteryPercent,
            wakeLock: n.wakeLock,
            tailscaleIp: n.tailscaleIp ?? null,
          })),
          null,
          2
        )}\nActive Alerts: ${JSON.stringify(activeAlerts)}`
      : "",
    includeJobs && recentJobs.length > 0
      ? `\nProblematic Agent Jobs:\n${JSON.stringify(recentJobs, null, 2)}`
      : "",
    includeAudit && errorAudit.length > 0
      ? `\nRecent Audit Errors / Denials:\n${JSON.stringify(errorAudit, null, 2)}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  const encoder = new TextEncoder();
  try {
    const interactionStream = await ai.interactions.create({
      model: DEFAULT_GEMINI_MODEL,
      system_instruction: systemInstruction,
      input,
      stream: true,
      store: false,
    });

    recordAudit({
      actor: auth.actor,
      source: "ai_troubleshoot_api",
      action: "troubleshoot.stream",
      target: nodeId || "fleet",
      status: "ok",
      detail: `Recalled ${memories.length} memories for diagnosis.`,
    });

    const readable = new ReadableStream({
      async start(controller) {
        try {
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                meta: {
                  modelUsed: DEFAULT_GEMINI_MODEL,
                  memoriesRecalled: memories.map((m) => ({
                    id: m.id,
                    title: m.title,
                    category: m.category,
                  })),
                },
              })}\n\n`
            )
          );
          for await (const event of interactionStream) {
            if (
              event.event_type === "step.delta" &&
              event.delta.type === "text" &&
              event.delta.text
            ) {
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify({ delta: event.delta.text })}\n\n`)
              );
            }
          }
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({ done: true, modelUsed: DEFAULT_GEMINI_MODEL })}\n\n`
            )
          );
        } catch (streamErr) {
          const info = classifyGeminiError(streamErr);
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({ error: info.message, code: info.code })}\n\n`
            )
          );
        } finally {
          controller.close();
        }
      },
    });

    return new Response(readable, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (err) {
    const info = classifyGeminiError(err);
    return NextResponse.json(
      { ok: false, error: info.message, code: info.code },
      { status: info.status }
    );
  }
}
