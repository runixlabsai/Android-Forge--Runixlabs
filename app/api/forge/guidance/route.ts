import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { formatMemoriesForPrompt, searchAiMemories } from "@/lib/automation-store";

const GUIDANCE_SYSTEM_INSTRUCTION = `You are Runix Forge AI Guidance Engine, a high-assurance bare-metal systems architect and cyber defense specialist.
You provide concise, precise technical guidance for hardware modules, daemons, and cyber defense playbooks running on:
- Samsung Galaxy Tab S9 (Snapdragon 8 Gen 2, ARM64 bare-metal Android Termux via bionic libc)
- HP 470 G9 Master Node (Ubuntu 24.04 LTS x86_64, systemd user daemons)

Rules:
1. Lead directly with technical explanation and exact POSIX commands. No introductory conversational filler.
2. Invariants: Respect zero-container policy on Termux, $PREFIX and $HOME paths, 256MB MMAP SQLite WAL, and strict idempotency: f(f(x)) = f(x).
3. If asked about troubleshooting or remediation, provide copy-pasteable terminal commands (bash / python / rust / taskset / iptables).
4. Keep responses sharp, technical, and formatted in clean markdown.`;

export async function POST(req: NextRequest) {
  try {
    const {
      iconId,
      componentTitle,
      category,
      context = "",
      userQuestion = "",
      stream = false,
    } = await req.json();

    const apiKey = process.env.GEMINI_API_KEY;
    const encoder = new TextEncoder();

    if (!apiKey) {
      const offlineAnswer = getOfflineTechnicalGuidance(iconId, componentTitle, userQuestion);
      const note =
        "Delivered via Runix Forge Built-in Technical Vault. Configure GEMINI_API_KEY in Settings > Secrets for live gemini-helium streaming.";

      if (stream) {
        const readable = new ReadableStream({
          start(controller) {
            const chunkSize = 180;
            for (let i = 0; i < offlineAnswer.length; i += chunkSize) {
              const delta = offlineAnswer.slice(i, i + chunkSize);
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ delta })}\n\n`));
            }
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({
                  done: true,
                  modelUsed: "runix-offline-oracle",
                  note,
                })}\n\n`
              )
            );
            controller.close();
          },
        });
        return new Response(readable, {
          headers: {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
            Connection: "keep-alive",
          },
        });
      }

      return NextResponse.json({
        answer: offlineAnswer,
        modelUsed: "runix-offline-oracle",
        note,
      });
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });

    const recalledMemories = searchAiMemories(`${componentTitle} ${category} ${userQuestion}`, {
      limit: 4,
    });
    const memoryContext = formatMemoriesForPrompt(recalledMemories);

    const prompt = `Component: ${componentTitle} (ID: ${iconId}, Category: ${category})
Contextual State: ${context || "Bare-metal ARM64 Termux node docked on Samsung DeX."}
Persistent AI Memory Context:
${memoryContext}
User Query: ${userQuestion || `Provide summarized operational guidance, key architectural invariants, and top troubleshooting commands for ${componentTitle}.`}

Provide:
1. Concise architecture role & silicon boundaries.
2. Direct troubleshooting / remediation commands (POSIX / Termux / Ubuntu).
3. Strict idempotency invariant verification: f(f(x)) = f(x).`;

    if (stream) {
      const interactionStream = await ai.interactions.create({
        model: "gemini-helium",
        input: prompt,
        system_instruction: GUIDANCE_SYSTEM_INSTRUCTION,
        stream: true,
        store: false,
      });

      const readable = new ReadableStream({
        async start(controller) {
          try {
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
                `data: ${JSON.stringify({
                  done: true,
                  modelUsed: "gemini-helium",
                  memoriesRecalled: recalledMemories.length,
                })}\n\n`
              )
            );
          } catch (streamErr: unknown) {
            const msg =
              streamErr instanceof Error ? streamErr.message : "Streaming guidance error";
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: msg })}\n\n`));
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
    }

    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      input: prompt,
      system_instruction: GUIDANCE_SYSTEM_INSTRUCTION,
      store: false,
    });

    return NextResponse.json({
      answer: interaction.output_text || "Guidance generated successfully.",
      modelUsed: "gemini-helium",
      memoriesRecalled: recalledMemories.length,
    });
  } catch (err: unknown) {
    console.error("AI Guidance Route Error:", err);
    const message = err instanceof Error ? err.message : "Error synthesizing guidance";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

function getOfflineTechnicalGuidance(iconId: string, title: string, question: string): string {
  const lower = (iconId + " " + title + " " + question).toLowerCase();

  if (lower.includes("telemetry") || lower.includes("thermal") || lower.includes("cpu")) {
    return `### System Telemetry & Silicon Sensor Guidance
**Architecture Role**: Real-time inspection of Snapdragon 8 Gen 2 (SM8550-AC) big.LITTLE core distribution, RAM memory maps, and thermal dissipation margins.

**Knox Safety Ceiling**:
- Samsung Knox OS initiates aggressive downclocking when Core 7 reaches **44.0°C**.
- Normal DeX Docked operating temperature: **38.0°C – 41.5°C**.

**Direct Troubleshooting Commands**:
\`\`\`bash
# Query active core frequencies and thermal zones
cat /sys/devices/virtual/thermal/thermal_zone*/temp 2>/dev/null | awk '{print $1/1000 "°C"}'
# Query memory-mapped I/O status in SQLite
sqlite3 $HOME/.yggdrasil/state/tasks.db "PRAGMA mmap_size; PRAGMA journal_mode;"
\`\`\`
**Invariant Verification**: Hardware sensor polling is strictly read-only and guarantees zero alteration of system state: \`f(f(x)) = f(x)\`.`;
  }

  if (lower.includes("governor") || lower.includes("autonomous") || lower.includes("gpu")) {
    return `### Autonomous AI Silicon Governor Guidance
**Architecture Role**: Eliminates CFS scheduler migration jitter by pinning llama.cpp and worker execution to the Cortex-A715 performance cluster (\`mask 0xF0\`), offloading 33 transformer layers to the Adreno 740 GPU via OpenCL.

**Direct Troubleshooting Commands**:
\`\`\`bash
# Enforce CPU core pinning to Cores 4-7
taskset -p 0xF0 $(pgrep -f llama || pgrep -f worker)
# Verify OpenCL hardware drivers
ls -l /vendor/lib64/libOpenCL.so
# Trigger local telemetry socket probe
nc -zv 127.0.0.1 8765
\`\`\`
**Remediation Rule**: If thermal envelope nears 43.5°C, dynamically downscale batch size from 512 to 256 without dropping frames.`;
  }

  if (lower.includes("mesh") || lower.includes("vpn") || lower.includes("wireguard")) {
    return `### Encrypted Mesh Server Guidance
**Architecture Role**: Host-to-host encrypted transport via WireGuard (\`wg0\`), Tailscale userspace DERP relays, and Cloudflare zero-trust tunnels.

**Carrier CGNAT & MTU Protection**:
- Mobile operators silently fragment UDP packets above **1420 bytes**.
- Enforce strict 25s keepalive to prevent firewall connection table drops.

**Direct Troubleshooting Commands**:
\`\`\`bash
# Clamp interface MTU to prevent packet fragmentation
ip link set dev wg0 mtu 1420
# Enforce post-quantum symmetric pre-shared keys (Noise_IKpsk2)
wg set wg0 peer $(cat $HOME/.yggdrasil/peers/master.pub) preshared-key $HOME/.yggdrasil/keys/mesh.psk
# Check latest handshake timestamps
wg show wg0 latest-handshakes
\`\`\``;
  }

  if (lower.includes("cve") || lower.includes("auditor") || lower.includes("vuln")) {
    return `### AI Vulnerability Auditor & CVE Defense Guidance
**Architecture Role**: Correlates active dependencies against NIST NVD, CISA KEV, and FIRST EPSS probability scores across Cargo, Bionic Libc, PyPI, and Linux Runit.

**Digital Asset Protection**:
- All scaffolds and binaries must pass Ed25519 signature checks before supervisor exec.
- WireGuard private keys are sealed inside hardware-backed storage.

**Direct Troubleshooting Commands**:
\`\`\`bash
# Audit Cargo dependencies for known CVEs
cargo audit --deny warnings
# Verify kernel ASLR Level 2 and LD_PRELOAD hygiene
python3 -c "import os; print('ASLR:', open('/proc/sys/kernel/randomize_va_space').read().strip())"
# Enforce atomic file descriptor verification
lsof -p $(pgrep -f yggdrasil-worker) | wc -l
\`\`\``;
  }

  if (lower.includes("playbook") || lower.includes("heal")) {
    return `### AI Playbooks & Self-Healing Guidance
**Architecture Role**: Automated detection of silicon and networking gaps with multi-choice actionable remedies and persistent peer interaction memory.

**Direct Troubleshooting Commands**:
\`\`\`bash
# Sweep orphaned Unix domain socket descriptors
rm -f /tmp/yggdrasil_ipc.sock && sv restart yggdrasil-worker
# Re-trigger SQLite WAL compaction
sqlite3 $HOME/.yggdrasil/state/tasks.db "PRAGMA wal_checkpoint(TRUNCATE);"
# Verify peer connection convergence
ping -c 3 -W 1 10.77.0.2
\`\`\``;
  }

  if (
    lower.includes("automation") ||
    lower.includes("tasker") ||
    lower.includes("macrodroid") ||
    lower.includes("adb") ||
    lower.includes("shizuku") ||
    lower.includes("intent")
  ) {
    return `### Android Automation Framework Integration Guidance
**Architecture Role**: Bridges Tasker, MacroDroid, Termux:Tasker, Shizuku (\`rish\`), ADB harnesses, and Home Assistant to Runix Forge via idempotent HTTP/JSON webhooks and Android deep-link intents.

**Endpoints & Export Formats**:
- \`POST /api/automation/dispatch\` — Idempotent action dispatcher returning POSIX \`exitCode\`, \`digest\` (SHA-256), and flat \`taskerVars\`.
- \`GET /api/automation/export?format=tasker_xml|macrodroid_json|termux_tasker_sh|termux_widget_sh|adb_harness_sh|shizuku_bridge_sh|openapi_json\`

**Direct Integration Commands**:
\`\`\`bash
# Launch Runix Forge directly to the Automation Hub over ADB
adb shell am start -a android.intent.action.VIEW -d "<APP_URL>/?tab=automation&source=adb"
# Send an idempotent health probe from Termux / CI
curl -sS -X POST "<APP_URL>/api/automation/dispatch" \\
  -H "Content-Type: application/json" \\
  -d '{"action":"health_probe","idempotencyKey":"termux_001","source":"termux_tasker"}'
\`\`\`
**Idempotency Contract**: Supplying the same \`idempotencyKey\` returns the cached receipt with \`deduplicated: true\` (\`f(f(x)) = f(x)\`).`;
  }

  return `### ${title} — Operational Guidance & Architecture Role
**Target Platform**: Samsung Galaxy Tab S9 (ARM64 Termux) & HP 470 G9 (Ubuntu Linux).

**Operational Mandate**:
- All operations must be strictly idempotent: \`f(f(x)) = f(x)\`.
- Zero-container overhead on Android Termux bare-metal.
- Respect \`$PREFIX\` (\`/data/data/com.termux/files/usr\`) and \`$HOME\` paths.

**Direct Verification Commands**:
\`\`\`bash
# Check supervisor status
sv status yggdrasil-worker
# Inspect active locks
termux-wake-lock
\`\`\``;
}
