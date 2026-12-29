import { NextRequest, NextResponse } from "next/server";
import {
  MAX_PAYLOAD_BYTES,
  checkRateLimit,
  getAuthMode,
  verifyWebhookAuth,
} from "@/lib/automation-store";
import {
  MCP_PROMPTS,
  MCP_PROTOCOL_VERSION,
  MCP_RESOURCES,
  MCP_SERVER_INFO,
  MCP_TOOLS,
  type JsonRpcRequest,
  generateMcpClientConfigs,
  handleMcpJsonRpc,
} from "@/lib/mcp-server";

function getRequestOrigin(req: NextRequest): string {
  const proto = req.headers.get("x-forwarded-proto") || "https";
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || "127.0.0.1:3000";
  return `${proto}://${host}`;
}

export async function GET(req: NextRequest) {
  const origin = getRequestOrigin(req);
  return NextResponse.json(
    {
      protocol: "mcp",
      transport: "streamable-http",
      protocolVersion: MCP_PROTOCOL_VERSION,
      serverInfo: MCP_SERVER_INFO,
      endpoint: `${origin}/api/mcp`,
      authMode: getAuthMode(),
      toolsCount: MCP_TOOLS.length,
      resourcesCount: MCP_RESOURCES.length,
      promptsCount: MCP_PROMPTS.length,
      tools: MCP_TOOLS,
      resources: MCP_RESOURCES,
      prompts: MCP_PROMPTS,
      clientConfigs: generateMcpClientConfigs(origin),
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  const rate = checkRateLimit(req);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: {
          code: -32029,
          message: `Rate limit exceeded. Retry in ${rate.retryAfterSec}s.`,
        },
      },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  let rawBody = "";
  try {
    rawBody = await req.text();
  } catch {
    return NextResponse.json(
      { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Unable to read request body." } },
      { status: 400 }
    );
  }

  if (Buffer.byteLength(rawBody, "utf8") > MAX_PAYLOAD_BYTES) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32600, message: `Payload exceeds maximum size of ${MAX_PAYLOAD_BYTES} bytes.` },
      },
      { status: 413 }
    );
  }

  const auth = verifyWebhookAuth(req, rawBody);
  if (!auth.allowed) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32001, message: auth.reason || "Unauthorized MCP request." },
      },
      { status: 401 }
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Invalid JSON payload." } },
      { status: 400 }
    );
  }

  const origin = getRequestOrigin(req);

  if (Array.isArray(parsed)) {
    if (parsed.length === 0 || parsed.length > 20) {
      return NextResponse.json(
        { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Batch size must be 1..20." } },
        { status: 400 }
      );
    }
    const responses = parsed
      .map((item) => handleMcpJsonRpc((item || {}) as JsonRpcRequest, origin, auth).payload)
      .filter((p): p is Record<string, unknown> => p !== null);

    if (responses.length === 0) {
      return new NextResponse(null, { status: 202 });
    }
    return NextResponse.json(responses, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const { status, payload } = handleMcpJsonRpc((parsed || {}) as JsonRpcRequest, origin, auth);
  if (!payload) {
    return new NextResponse(null, { status: 202 });
  }

  return NextResponse.json(payload, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}
