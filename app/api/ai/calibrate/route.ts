import { NextRequest, NextResponse } from "next/server";
import {
  MAX_PAYLOAD_BYTES,
  checkRateLimit,
  createAiMemory,
  formatMemoriesForPrompt,
  getAiGovernancePolicy,
  listFleetNodes,
  recordAudit,
  saveAiDiagnostic,
  searchAiMemories,
  upsertFleetNode,
  verifyWebhookAuth,
} from "@/lib/automation-store";
import {
  type DetectedHardwareSnapshot,
  buildCalibrationProfile,
  parseShellProbeOutput,
} from "@/lib/device-calibration";
import {
  DEFAULT_GEMINI_MODEL,
  classifyGeminiError,
  getServerGeminiClient,
} from "@/lib/gemini-client";

const CALIBRATION_ADVISORY_SCHEMA = {
  type: "object",
  properties: {
    executiveSummary: { type: "string" },
    recommendedProfile: { type: "string", enum: ["MAX_COMPUTE", "BALANCED", "THERMAL_SAFE", "BATTERY_GUARD"] },
    recommendedTasksetMask: { type: "string" },
    recommendedThreads: { type: "integer" },
    recommendedSqliteMmapMb: { type: "integer" },
    recommendedThermalCeilingC: { type: "number" },
    warnings: { type: "array", items: { type: "string" } },
    tuningSteps: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          rationale: { type: "string" },
          command: { type: "string" },
        },
        required: ["title", "rationale", "command"],
      },
    },
    memoryNote: { type: "string" },
  },
  required: [
    "executiveSummary",
    "recommendedProfile",
    "recommendedTasksetMask",
    "recommendedThreads",
    "recommendedSqliteMmapMb",
    "recommendedThermalCeilingC",
    "tuningSteps",
  ],
};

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

  const nodeId = typeof body.nodeId === "string" && body.nodeId.trim() ? body.nodeId.trim() : null;
  const probeText = typeof body.probeText === "string" ? body.probeText.trim() : "";
  const goal =
    typeof body.goal === "string" && body.goal.trim()
      ? body.goal.trim().slice(0, 300)
      : "Maximize sustained bare-metal throughput while staying safely below thermal throttling limits.";
  const saveToMemory = body.saveToMemory === true;
  const registerNode = body.registerNode === true;

  const existingNode = nodeId ? listFleetNodes().find((n) => n.id === nodeId) : undefined;
  if (!probeText && !existingNode) {
    return NextResponse.json(
      { ok: false, error: "Provide either raw shell 'probeText' or a valid fleet 'nodeId'." },
      { status: 400 }
    );
  }

  const parsed = probeText ? parseShellProbeOutput(probeText) : {};
  const now = new Date().toISOString();
  const hardware: DetectedHardwareSnapshot = {
    source: probeText ? "shell_probe" : "browser_probe",
    detectedAt: now,
    deviceModel: parsed.deviceModel ?? existingNode?.name ?? null,
    manufacturer: parsed.manufacturer ?? null,
    deviceCodename: parsed.deviceCodename ?? existingNode?.id ?? null,
    platform: parsed.platform ?? existingNode?.platform ?? "termux_arm64",
    osName: parsed.osName ?? (existingNode?.platform === "ubuntu_x86_64" ? "Ubuntu Linux" : "Android"),
    osVersion: parsed.osVersion ?? null,
    architecture: parsed.architecture ?? existingNode?.arch ?? "aarch64",
    bitness: null,
    cpuCores: parsed.cpuCores ?? null,
    ramGb: parsed.ramGb ?? null,
    gpuRenderer: null,
    gpuVendor: null,
    screenInfo: null,
    touchPoints: null,
    socOrHardware: parsed.socOrHardware ?? null,
    androidSdk: parsed.androidSdk ?? null,
    securityPatch: parsed.securityPatch ?? null,
    firmwareBuildId: parsed.firmwareBuildId ?? null,
    kernelVersion: parsed.kernelVersion ?? null,
    bootloaderLocked: parsed.bootloaderLocked ?? null,
    batteryPercent: parsed.batteryPercent ?? existingNode?.batteryPercent ?? null,
    batteryCharging: parsed.batteryCharging ?? null,
    thermalC: parsed.thermalC ?? existingNode?.thermalC ?? null,
    networkType: null,
    saveData: null,
    isStandalonePwa: false,
  };

  const baseline = buildCalibrationProfile(hardware);
  const policy = getAiGovernancePolicy();
  const memories = searchAiMemories(
    `calibration hardware ${hardware.deviceModel || ""} ${hardware.socOrHardware || ""} ${hardware.architecture} thermal sqlite taskset`,
    { nodeId: existingNode?.id ?? nodeId, limit: policy.maxContextMemories }
  );

  try {
    const ai = getServerGeminiClient();
    const interaction = await ai.interactions.create({
      model: DEFAULT_GEMINI_MODEL,
      system_instruction:
        "You are Runix Forge AI Hardware Calibration Engine. Review the detected hardware snapshot, deterministic calibration baseline, governance policy, and historical persistent memories. Produce tailored, safe tuning parameters and exact copy-pasteable POSIX/Termux/Linux commands. Output JSON matching the schema.",
      input: [
        `Optimization Goal: ${goal}`,
        `\nActive Governance Policy:\n${JSON.stringify(policy, null, 2)}`,
        `\nHardware Snapshot:\n${JSON.stringify(hardware, null, 2)}`,
        `\nDeterministic Baseline Calibration:\n${JSON.stringify(
          {
            profileId: baseline.profileId,
            profileLabel: baseline.profileLabel,
            cpuAffinityMask: baseline.cpuAffinityMask,
            workerThreads: baseline.workerThreads,
            sqliteMmapMb: baseline.sqliteMmapMb,
            thermalThrottleC: baseline.thermalThrottleC,
            thermalCriticalC: baseline.thermalCriticalC,
            wireguardMtu: baseline.wireguardMtu,
            wakeLockPolicy: baseline.wakeLockPolicy,
          },
          null,
          2
        )}`,
        `\nPersistent Memory Context:\n${formatMemoriesForPrompt(memories)}`,
      ].join("\n"),
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: CALIBRATION_ADVISORY_SCHEMA,
      },
      store: false,
    });

    const advisory = JSON.parse(interaction.output_text?.trim() || "{}") as {
      executiveSummary?: string;
      recommendedProfile?: string;
      recommendedTasksetMask?: string;
      recommendedThreads?: number;
      recommendedSqliteMmapMb?: number;
      recommendedThermalCeilingC?: number;
      warnings?: string[];
      tuningSteps?: Array<{ title: string; rationale: string; command: string }>;
      memoryNote?: string;
    };

    let savedMemoryId: string | null = null;
    if (saveToMemory || policy.memoryAutoCapture) {
      const mem = createAiMemory({
        category: "calibration",
        title: `Calibration: ${hardware.deviceModel || existingNode?.id || hardware.architecture}`,
        content:
          advisory.memoryNote ||
          `${advisory.executiveSummary || baseline.profileLabel} | mask=${advisory.recommendedTasksetMask || baseline.cpuAffinityMask}, threads=${advisory.recommendedThreads || baseline.workerThreads}, mmap=${advisory.recommendedSqliteMmapMb || baseline.sqliteMmapMb}MB, thermalCeiling=${advisory.recommendedThermalCeilingC || baseline.thermalCriticalC}°C.`,
        tags: ["calibration", hardware.architecture, hardware.platform],
        nodeId: existingNode?.id ?? nodeId,
        confidence: 0.9,
        source: "ai_calibration",
      });
      savedMemoryId = mem.id;
    }

    if (registerNode) {
      const safeNodeId = (
        existingNode?.id ||
        nodeId ||
        hardware.deviceCodename ||
        hardware.deviceModel ||
        "calibrated-node"
      )
        .replace(/[^a-zA-Z0-9._-]/g, "-")
        .slice(0, 64);
      upsertFleetNode({
        id: safeNodeId,
        name:
          [hardware.manufacturer, hardware.deviceModel].filter(Boolean).join(" ") || safeNodeId,
        platform: hardware.platform,
        arch: hardware.architecture,
        batteryPercent: hardware.batteryPercent,
        thermalC: hardware.thermalC,
        wakeLock: baseline.wakeLockPolicy !== "not_required",
        wireguardHandshakeSec: existingNode?.wireguardHandshakeSec ?? null,
        tailscaleIp: existingNode?.tailscaleIp ?? null,
        tailscaleHostname: existingNode?.tailscaleHostname ?? null,
        tailnetOnline: existingNode?.tailnetOnline ?? null,
        lastSource: "ai_calibration",
        lastSeen: now,
      });
    }

    const diagnostic = saveAiDiagnostic({
      mode: "calibration",
      nodeId: existingNode?.id ?? nodeId,
      title: `AI Calibration: ${hardware.deviceModel || hardware.architecture}`,
      summary: advisory.executiveSummary || `Profile ${advisory.recommendedProfile || baseline.profileLabel}.`,
      riskScore: null,
      modelUsed: DEFAULT_GEMINI_MODEL,
      memoryIdsUsed: memories.map((m) => m.id),
      savedMemoryId,
      details: { hardware, baseline, advisory },
    });

    recordAudit({
      actor: auth.actor,
      source: "ai_calibration_api",
      action: "calibration.ai_analyze",
      target: existingNode?.id ?? nodeId ?? hardware.architecture,
      status: "ok",
      detail: `profile=${advisory.recommendedProfile || baseline.profileLabel}`,
    });

    return NextResponse.json(
      {
        ok: true,
        modelUsed: DEFAULT_GEMINI_MODEL,
        hardware,
        baseline,
        advisory,
        memoryIdsUsed: memories.map((m) => m.id),
        savedMemoryId,
        diagnostic,
      },
      { status: 200 }
    );
  } catch (err) {
    const info = classifyGeminiError(err);
    return NextResponse.json(
      { ok: false, error: info.message, code: info.code, hardware, baseline },
      { status: info.status }
    );
  }
}
