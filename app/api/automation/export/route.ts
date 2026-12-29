import { NextRequest, NextResponse } from "next/server";
import {
  type ExportFormatId,
  generateAdbHarnessScript,
  generateDeviceProbeScript,
  generateMacroDroidJson,
  generateOpenApiSpec,
  generateShizukuBridgeScript,
  generateTaskerProjectXml,
  generateTermuxAgentScript,
  generateTermuxTaskerScript,
  generateTermuxWidgetScript,
} from "@/lib/android-automation";
import {
  generateTailscaleAclPolicy,
  generateTailscaleAndroidScript,
  generateTailscalePtyBridgeScript,
  generateTailscaleSetupScript,
} from "@/lib/tailscale";
import {
  generateMcpClientConfigs,
  generateMcpStdioBridgeScript,
} from "@/lib/mcp-server";
import {
  generateKotlinAndroidBridge,
  generateTwaManifestJson,
} from "@/lib/android-native";

function resolveBaseUrl(req: NextRequest): string {
  const custom = req.nextUrl.searchParams.get("origin");
  if (custom && /^https?:\/\//i.test(custom)) {
    return custom.replace(/\/+$/, "");
  }
  const proto = req.headers.get("x-forwarded-proto") || "https";
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || "localhost:3000";
  return `${proto}://${host}`;
}

const EXPORT_MAP: Record<
  ExportFormatId,
  {
    filename: string;
    contentType: string;
    build: (baseUrl: string) => string;
  }
> = {
  tasker_xml: {
    filename: "RunixForge_Automation.prj.xml",
    contentType: "application/xml; charset=utf-8",
    build: generateTaskerProjectXml,
  },
  macrodroid_json: {
    filename: "RunixForge_MacroDroid.json",
    contentType: "application/json; charset=utf-8",
    build: generateMacroDroidJson,
  },
  termux_tasker_sh: {
    filename: "runix_forge_dispatch.sh",
    contentType: "text/x-shellscript; charset=utf-8",
    build: generateTermuxTaskerScript,
  },
  termux_widget_sh: {
    filename: "Runix_Forge_Console.sh",
    contentType: "text/x-shellscript; charset=utf-8",
    build: generateTermuxWidgetScript,
  },
  termux_agent_sh: {
    filename: "runix_termux_agent.sh",
    contentType: "text/x-shellscript; charset=utf-8",
    build: generateTermuxAgentScript,
  },
  device_probe_sh: {
    filename: "runix_device_probe.sh",
    contentType: "text/x-shellscript; charset=utf-8",
    build: generateDeviceProbeScript,
  },
  adb_harness_sh: {
    filename: "runix_adb_harness.sh",
    contentType: "text/x-shellscript; charset=utf-8",
    build: generateAdbHarnessScript,
  },
  shizuku_bridge_sh: {
    filename: "runix_shizuku_bridge.sh",
    contentType: "text/x-shellscript; charset=utf-8",
    build: generateShizukuBridgeScript,
  },
  openapi_json: {
    filename: "runix-forge-automation-openapi.json",
    contentType: "application/json; charset=utf-8",
    build: generateOpenApiSpec,
  },
  tailscale_setup_sh: {
    filename: "runix_tailscale_hub_setup.sh",
    contentType: "text/x-shellscript; charset=utf-8",
    build: generateTailscaleSetupScript,
  },
  tailscale_android_sh: {
    filename: "runix_tailscale_android.sh",
    contentType: "text/x-shellscript; charset=utf-8",
    build: generateTailscaleAndroidScript,
  },
  tailscale_acl_json: {
    filename: "runix-tailscale-acl.hujson",
    contentType: "application/json; charset=utf-8",
    build: () => generateTailscaleAclPolicy(),
  },
  tailscale_pty_bridge_sh: {
    filename: "runix_tailscale_pty_bridge.sh",
    contentType: "text/x-shellscript; charset=utf-8",
    build: generateTailscalePtyBridgeScript,
  },
  mcp_config_json: {
    filename: "runix-mcp-clients.json",
    contentType: "application/json; charset=utf-8",
    build: (baseUrl) => JSON.stringify(generateMcpClientConfigs(baseUrl), null, 2),
  },
  mcp_stdio_mjs: {
    filename: "runix_mcp_stdio_bridge.mjs",
    contentType: "text/javascript; charset=utf-8",
    build: generateMcpStdioBridgeScript,
  },
  twa_manifest_json: {
    filename: "twa-manifest.json",
    contentType: "application/json; charset=utf-8",
    build: generateTwaManifestJson,
  },
  kotlin_bridge_kt: {
    filename: "RunixAndroidBridge.kt",
    contentType: "text/plain; charset=utf-8",
    build: generateKotlinAndroidBridge,
  },
};

export async function GET(req: NextRequest) {
  const format = (req.nextUrl.searchParams.get("format") || "") as ExportFormatId;
  const spec = EXPORT_MAP[format];

  if (!spec) {
    return NextResponse.json(
      {
        error: `Invalid format '${format}'.`,
        supportedFormats: Object.keys(EXPORT_MAP),
      },
      { status: 400 }
    );
  }

  const baseUrl = resolveBaseUrl(req);
  const content = spec.build(baseUrl);
  const download = req.nextUrl.searchParams.get("download") !== "0";

  return new NextResponse(content, {
    status: 200,
    headers: {
      "Content-Type": spec.contentType,
      "Cache-Control": "no-store",
      ...(download
        ? { "Content-Disposition": `attachment; filename="${spec.filename}"` }
        : {}),
    },
  });
}
