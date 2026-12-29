export type AutomationAction =
  | "health_probe"
  | "calibrate_device"
  | "validate_script"
  | "remediate_script"
  | "transpile_unit"
  | "stage_quarantine"
  | "list_scaffolds";

export type AutomationFrameworkId =
  | "tasker"
  | "macrodroid"
  | "termux_tasker"
  | "adb"
  | "shizuku"
  | "webhook";

export type ExportFormatId =
  | "tasker_xml"
  | "macrodroid_json"
  | "termux_tasker_sh"
  | "termux_widget_sh"
  | "termux_agent_sh"
  | "device_probe_sh"
  | "adb_harness_sh"
  | "shizuku_bridge_sh"
  | "openapi_json"
  | "tailscale_setup_sh"
  | "tailscale_android_sh"
  | "tailscale_acl_json"
  | "tailscale_pty_bridge_sh"
  | "mcp_config_json"
  | "mcp_stdio_mjs"
  | "twa_manifest_json"
  | "kotlin_bridge_kt";

export interface AutomationActionSpec {
  id: AutomationAction;
  label: string;
  description: string;
  defaultPayload: Record<string, unknown>;
}

export const AUTOMATION_ACTIONS: AutomationActionSpec[] = [
  {
    id: "health_probe",
    label: "Health Probe",
    description:
      "Verify Runix Forge webhook reachability, idempotency ledger state, and runtime readiness for Android triggers.",
    defaultPayload: {
      device: "SM-X810",
      source: "tasker",
    },
  },
  {
    id: "calibrate_device",
    label: "Calibrate Device",
    description:
      "Auto-identify device hardware/firmware from getprop, uname, and /proc/meminfo output and return tuned CPU affinity, SQLite MMAP, thermal ceilings, and calibration script.",
    defaultPayload: {
      autoRegister: false,
      nodeId: "tab-s9-arm64",
      probeText: `[ro.product.manufacturer]: [samsung]
[ro.product.model]: [SM-X810]
[ro.product.device]: [gts9wifi]
[ro.soc.model]: [SM8550-AC]
[ro.product.cpu.abi]: [arm64-v8a]
[ro.build.version.release]: [14]
[ro.build.version.sdk]: [34]
[ro.build.version.security_patch]: [2026-10-01]
[ro.build.display.id]: [UP1A.231005.007.X810XXU4BXH3]
MemTotal: 11732456 kB
cores=8
thermal_c=39.2
battery_percent=88`,
    },
  },
  {
    id: "validate_script",
    label: "Validate Script",
    description:
      "Run static POSIX, Termux $PREFIX, wake-lock, and zero-container invariant checks. Returns POSIX exit code 0 (pass) or 2 (critical violation).",
    defaultPayload: {
      filename: "worker.sh",
      code: `#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
export PREFIX="\${PREFIX:-/data/data/com.termux/files/usr}"
export HOME="\${HOME:-/data/data/com.termux/files/home}"
validate_environment() {
  command -v termux-wake-lock >/dev/null 2>&1 || exit 127
}
trap 'termux-wake-unlock 2>/dev/null || true' EXIT SIGINT SIGTERM
validate_environment
termux-wake-lock
echo "ok"`,
    },
  },
  {
    id: "remediate_script",
    label: "Remediate Idempotency",
    description:
      "Patch non-idempotent bash or Python scripts with set -euo pipefail, signal traps, $PREFIX normalization, and atomic writes.",
    defaultPayload: {
      filename: "unsafe_hook.sh",
      code: `echo "Starting"
echo "export PATH=/usr/bin:$PATH" >> ~/.bashrc
mkdir /tmp/runix_work`,
    },
  },
  {
    id: "transpile_unit",
    label: "Transpile Service",
    description:
      "Bidirectionally convert Ubuntu systemd units to Termux runit service scripts (or runit back to systemd).",
    defaultPayload: {
      direction: "systemd_to_runit",
      daemonName: "runix-edge-worker",
      code: `[Unit]
Description=Runix Edge Worker
After=network-online.target

[Service]
Type=simple
WorkingDirectory=%h/.yggdrasil
ExecStart=%h/.yggdrasil/bin/worker
Restart=always

[Install]
WantedBy=default.target`,
    },
  },
  {
    id: "stage_quarantine",
    label: "Stage Quarantine",
    description:
      "Wrap any script payload into a self-extracting Grey_Matrix quarantine stager with SHA-256 verification and atomic promotion.",
    defaultPayload: {
      taskId: "ANDROID_TASK_001",
      targetPath: "$HOME/.yggdrasil/bin/auto_worker.sh",
      code: `#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
echo "[RUNIX] Verified automation payload executed."`,
    },
  },
  {
    id: "list_scaffolds",
    label: "List Scaffolds",
    description:
      "Return the machine-readable catalog of canonical Termux/Ubuntu scaffold IDs, filenames, targets, and categories.",
    defaultPayload: {
      targetFilter: "all",
    },
  },
];

export interface ExitCodeEntry {
  code: number;
  name: string;
  meaning: string;
  retryable: boolean;
}

export const POSIX_EXIT_CODES: ExitCodeEntry[] = [
  { code: 0, name: "EX_OK", meaning: "Action completed or deduplicated idempotently.", retryable: false },
  { code: 1, name: "EX_GENERAL", meaning: "Runtime error or unhandled execution exception.", retryable: true },
  { code: 2, name: "EX_INVARIANT_FAIL", meaning: "Critical invariant or lint violation detected in payload.", retryable: false },
  { code: 64, name: "EX_USAGE", meaning: "Malformed JSON body, unknown action, or missing required field.", retryable: false },
  { code: 127, name: "EX_NOTFOUND", meaning: "Missing prerequisite Termux binary (jq, curl, termux-wake-lock).", retryable: false },
];

export const DEEP_LINK_TABS = [
  { id: "automation", label: "Automation Hub" },
  { id: "terminal", label: "Termux Terminal" },
  { id: "telemetry", label: "System Telemetry" },
  { id: "validator", label: "Invariants Linter" },
  { id: "synthesizer", label: "AI Synthesizer" },
  { id: "remediator", label: "Idempotency Remediator" },
  { id: "transpiler", label: "Systemd ⇄ Runit" },
  { id: "stager", label: "Grey_Matrix Stager" },
  { id: "canonical", label: "Scaffolds Vault" },
  { id: "mesh_server", label: "Encrypted Mesh" },
  { id: "autonomous", label: "AI Governor" },
  { id: "ai_core", label: "AI Core" },
  { id: "playbooks", label: "AI Playbooks" },
  { id: "auditor", label: "CVE Auditor" },
  { id: "hud", label: "3-Slot HUD" },
];

export function sanitizeBaseUrl(origin: string): string {
  const cleaned = (origin || "http://127.0.0.1:3000").trim().replace(/\/+$/, "");
  if (/^https?:\/\//i.test(cleaned)) return cleaned;
  return `https://${cleaned}`;
}

export function buildDeepLinkUrl(
  baseUrl: string,
  tabId: string,
  action?: string,
  source?: string
): string {
  const safeBase = sanitizeBaseUrl(baseUrl);
  const params = new URLSearchParams();
  params.set("tab", tabId);
  if (action) params.set("action", action);
  if (source) params.set("source", source);
  return `${safeBase}/?${params.toString()}`;
}

export function buildAndroidIntentUri(
  baseUrl: string,
  tabId: string,
  action?: string,
  pkg = "com.android.chrome"
): string {
  const deepUrl = buildDeepLinkUrl(baseUrl, tabId, action, "android_intent");
  const stripped = deepUrl.replace(/^https?:\/\//i, "");
  const scheme = deepUrl.startsWith("http://") ? "http" : "https";
  return `intent://${stripped}#Intent;scheme=${scheme};package=${pkg};action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end`;
}

export function buildAdbStartCommand(
  baseUrl: string,
  tabId: string,
  action?: string
): string {
  const deepUrl = buildDeepLinkUrl(baseUrl, tabId, action, "adb");
  return `adb shell am start -a android.intent.action.VIEW -d "${deepUrl}"`;
}

export function buildAdbBroadcastCommand(
  actionName = "com.runixforge.action.DISPATCH",
  taskAction: AutomationAction = "health_probe",
  idempotencyKey = "adb-task-001"
): string {
  return `adb shell am broadcast -a ${actionName} --es action "${taskAction}" --es idempotency_key "${idempotencyKey}"`;
}

export function generateTaskerProjectXml(baseUrl: string): string {
  const safeBase = sanitizeBaseUrl(baseUrl);
  const dispatchUrl = `${safeBase}/api/automation/dispatch`;
  const deepUrl = `${safeBase}/?tab=automation&amp;source=tasker`;
  const bodyJson = JSON.stringify({
    action: "health_probe",
    idempotencyKey: "%DATE_%TIME_tasker",
    source: "tasker",
    payload: { device: "%DEVMOD", battery: "%BATT" },
  })
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

  return `<TaskerData sr="" dvi="1" tv="6.3.13">
  <Project sr="proj0" ve="2">
    <cdate>1735499200000</cdate>
    <name>RunixForge_Automation</name>
    <tids>101,102</tids>
    <Img sr="icon" ve="2">
      <nme>mw_developer_mode</nme>
    </Img>
  </Project>
  <Task sr="task101">
    <cdate>1735499200000</cdate>
    <edate>1735499200000</edate>
    <id>101</id>
    <nme>RunixForge_HealthProbe</nme>
    <pri>100</pri>
    <Action sr="act0" ve="7">
      <code>339</code>
      <Bundle sr="arg0">
        <Vals sr="val">
          <net.dinglisch.android.tasker.RELEVANT_VARIABLES>&lt;StringArray sr=""&gt;&lt;_array_net.dinglisch.android.tasker.RELEVANT_VARIABLES0&gt;%http_data&lt;/_array_net.dinglisch.android.tasker.RELEVANT_VARIABLES0&gt;&lt;_array_net.dinglisch.android.tasker.RELEVANT_VARIABLES1&gt;%http_response_code&lt;/_array_net.dinglisch.android.tasker.RELEVANT_VARIABLES1&gt;&lt;/StringArray&gt;</net.dinglisch.android.tasker.RELEVANT_VARIABLES>
        </Vals>
      </Bundle>
      <Int sr="arg1" val="1"/>
      <Int sr="arg10" val="0"/>
      <Int sr="arg11" val="0"/>
      <Int sr="arg12" val="1"/>
      <Str sr="arg2" ve="3">${dispatchUrl}</Str>
      <Str sr="arg3" ve="3">Content-Type: application/json</Str>
      <Str sr="arg4" ve="3"/>
      <Str sr="arg5" ve="3">${bodyJson}</Str>
      <Str sr="arg6" ve="3"/>
      <Str sr="arg7" ve="3"/>
      <Int sr="arg8" val="30"/>
      <Int sr="arg9" val="0"/>
    </Action>
    <Action sr="act1" ve="7">
      <code>548</code>
      <Str sr="arg0" ve="3">Runix Forge HTTP %http_response_code: %http_data</Str>
      <Int sr="arg1" val="0"/>
    </Action>
  </Task>
  <Task sr="task102">
    <cdate>1735499200000</cdate>
    <edate>1735499200000</edate>
    <id>102</id>
    <nme>RunixForge_OpenConsole</nme>
    <pri>100</pri>
    <Action sr="act0" ve="7">
      <code>104</code>
      <Str sr="arg0" ve="3">${deepUrl}</Str>
      <Int sr="arg1" val="1"/>
    </Action>
  </Task>
</TaskerData>`;
}

export function generateMacroDroidJson(baseUrl: string): string {
  const safeBase = sanitizeBaseUrl(baseUrl);
  return JSON.stringify(
    {
      schemaVersion: "1.0",
      name: "Runix Forge — Android Automation Dispatch",
      description:
        "Idempotent HTTP webhook dispatch to Runix Forge from MacroDroid with status verification and console deep-link.",
      category: "Developer Automation",
      enabled: true,
      trigger: {
        type: "WidgetButton",
        label: "Runix Probe",
      },
      actions: [
        {
          type: "HTTPRequest",
          method: "POST",
          url: `${safeBase}/api/automation/dispatch`,
          headers: {
            "Content-Type": "application/json",
            "X-Runix-Source": "macrodroid",
          },
          body: {
            action: "health_probe",
            idempotencyKey: "{year}{month_digit}{dayofmonth}_{hour}_{minute}_macrodroid",
            source: "macrodroid",
            payload: {
              device: "{device_model}",
              battery: "{battery}",
            },
          },
          timeoutSeconds: 30,
          saveResponseToVariable: "runix_response",
          saveStatusCodeToVariable: "runix_http_code",
        },
        {
          type: "DisplayNotification",
          title: "Runix Forge ({lv=runix_http_code})",
          body: "{lv=runix_response}",
        },
      ],
      deepLinkFallback: `${safeBase}/?tab=automation&source=macrodroid`,
      constraints: [
        {
          type: "NetworkState",
          requireConnected: true,
        },
      ],
    },
    null,
    2
  );
}

export function generateTermuxTaskerScript(baseUrl: string): string {
  const safeBase = sanitizeBaseUrl(baseUrl);
  return `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# Script: ~/.termux/tasker/runix_forge_dispatch.sh
# Integration: Termux:Tasker / Tasker / MacroDroid / CLI Automation
# Target: Android Bare-Metal Termux (ARM64, bionic libc)
# Invariant: f(f(x)) = f(x) via deterministic idempotency keys
# ==============================================================================

set -euo pipefail

export PREFIX="\${PREFIX:-/data/data/com.termux/files/usr}"
export HOME="\${HOME:-/data/data/com.termux/files/home}"
RUNIX_URL="\${RUNIX_URL:-${safeBase}}"
ACTION="\${1:-health_probe}"
IDEMPOTENCY_KEY="\${2:-termux_\${ACTION}_\$(date -u +%Y%m%d%H%M)}"
PAYLOAD_JSON="\${3:-{\\"source\\":\\"termux_tasker\\"}}"
LOG_DIR="\${HOME}/.yggdrasil/logs"
LOG_FILE="\${LOG_DIR}/automation_dispatch.log"

validate_environment() {
    local required=("curl" "jq" "sha256sum" "mkdir")
    for bin in "\${required[@]}"; do
        if ! command -v "\$bin" >/dev/null 2>&1; then
            echo "[ERR] Missing binary: \$bin. Install via: pkg install curl jq coreutils -y" >&2
            exit 127
        fi
    done
    mkdir -p "\$LOG_DIR"
    chmod 700 "\$LOG_DIR"
}

cleanup() {
    local rc=\$?
    if command -v termux-wake-unlock >/dev/null 2>&1; then
        termux-wake-unlock 2>/dev/null || true
    fi
    exit "\$rc"
}
trap cleanup EXIT SIGINT SIGTERM

validate_environment

if command -v termux-wake-lock >/dev/null 2>&1; then
    termux-wake-lock 2>/dev/null || true
fi

REQUEST_BODY="\$(jq -n \\
    --arg action "\$ACTION" \\
    --arg key "\$IDEMPOTENCY_KEY" \\
    --argjson payload "\$PAYLOAD_JSON" \\
    '{action: \$action, idempotencyKey: \$key, source: "termux_tasker", payload: \$payload}')"

RESPONSE="\$(curl -sS --max-time 25 -w "\\n%{http_code}" \\
    -X POST "\${RUNIX_URL}/api/automation/dispatch" \\
    -H "Content-Type: application/json" \\
    -H "X-Runix-Source: termux_tasker" \\
    -d "\$REQUEST_BODY")"

HTTP_CODE="\$(echo "\$RESPONSE" | tail -n1)"
BODY="\$(echo "\$RESPONSE" | sed '\$d')"

printf '[%s] action=%s key=%s http=%s\\n' \\
    "\$(date -u +%Y-%m-%dT%H:%M:%SZ)" "\$ACTION" "\$IDEMPOTENCY_KEY" "\$HTTP_CODE" >> "\$LOG_FILE"

echo "\$BODY"

if [ "\$HTTP_CODE" -lt 200 ] || [ "\$HTTP_CODE" -ge 300 ]; then
    EXIT_CODE="\$(echo "\$BODY" | jq -r '.exitCode // 1' 2>/dev/null || echo 1)"
    exit "\$EXIT_CODE"
fi

EXIT_CODE="\$(echo "\$BODY" | jq -r '.exitCode // 0' 2>/dev/null || echo 0)"
exit "\$EXIT_CODE"
`;
}

export function generateTermuxWidgetScript(baseUrl: string): string {
  const safeBase = sanitizeBaseUrl(baseUrl);
  return `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# Script: ~/.shortcuts/Runix_Forge_Console.sh
# Integration: Termux:Widget (One-Tap Android Home Screen Shortcut)
# ==============================================================================

set -euo pipefail

RUNIX_URL="\${RUNIX_URL:-${safeBase}}"
ACTION="\${1:-open}"

if [ "\$ACTION" = "probe" ]; then
    curl -sS --max-time 15 -X POST "\${RUNIX_URL}/api/automation/dispatch" \\
        -H "Content-Type: application/json" \\
        -d '{"action":"health_probe","idempotencyKey":"widget_probe","source":"termux_widget"}' | jq .
    exit 0
fi

# Launch Runix Forge directly into the Android Automation Hub
if command -v termux-open-url >/dev/null 2>&1; then
    termux-open-url "\${RUNIX_URL}/?tab=automation&source=termux_widget"
else
    am start -a android.intent.action.VIEW -d "\${RUNIX_URL}/?tab=automation&source=termux_widget"
fi
`;
}

export function generateTermuxAgentScript(baseUrl: string): string {
  const safeBase = sanitizeBaseUrl(baseUrl);
  return `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# Script: ~/.yggdrasil/bin/runix_termux_agent.sh
# Integration: Termux runit service / cron / Termux:Boot heartbeat agent
# Purpose: Reports live battery, thermal, wake-lock, and WireGuard telemetry
#          to Runix Forge (/api/automation/nodes) using idempotent upserts.
# ==============================================================================

set -euo pipefail

export PREFIX="\${PREFIX:-/data/data/com.termux/files/usr}"
export HOME="\${HOME:-/data/data/com.termux/files/home}"
RUNIX_URL="\${RUNIX_URL:-${safeBase}}"
NODE_ID="\${RUNIX_NODE_ID:-\$(hostname | tr -cd 'a-zA-Z0-9._-')}"
NODE_NAME="\${RUNIX_NODE_NAME:-\$NODE_ID}"
INTERVAL_SEC="\${RUNIX_HEARTBEAT_SEC:-60}"
AUTH_TOKEN="\${RUNIX_AUTOMATION_TOKEN:-}"

validate_environment() {
    for bin in curl jq awk; do
        if ! command -v "\$bin" >/dev/null 2>&1; then
            echo "[ERR] Missing binary: \$bin. Run: pkg install curl jq gawk -y" >&2
            exit 127
        fi
    done
}

send_heartbeat() {
    local arch batt thermal wg_sec payload auth_args=()
    arch="\$(uname -m || echo aarch64)"
    batt="null"
    if command -v termux-battery-status >/dev/null 2>&1; then
        batt="\$(termux-battery-status 2>/dev/null | jq -r '.percentage // "null"' || echo null)"
    fi
    thermal="null"
    if [ -r /sys/class/thermal/thermal_zone0/temp ]; then
        thermal="\$(awk '{printf "%.1f", $1/1000}' /sys/class/thermal/thermal_zone0/temp 2>/dev/null || echo null)"
    fi
    wg_sec="null"
    if command -v wg >/dev/null 2>&1; then
        local latest
        latest="\$(wg show wg0 latest-handshakes 2>/dev/null | awk 'NR==1{print $2}' || true)"
        if [ -n "\$latest" ] && [ "\$latest" -gt 0 ] 2>/dev/null; then
            wg_sec="\$(( \$(date +%s) - latest ))"
        fi
    fi

    payload="\$(jq -n \\
        --arg id "\$NODE_ID" \\
        --arg name "\$NODE_NAME" \\
        --arg arch "\$arch" \\
        --argjson batt "\$batt" \\
        --argjson thermal "\$thermal" \\
        --argjson wg "\$wg_sec" \\
        '{id: \$id, name: \$name, platform: "termux_arm64", arch: \$arch, batteryPercent: \$batt, thermalC: \$thermal, wakeLock: true, wireguardHandshakeSec: \$wg, source: "termux_agent"}')"

    if [ -n "\$AUTH_TOKEN" ]; then
        auth_args=(-H "Authorization: Bearer \${AUTH_TOKEN}")
    fi

    curl -sS --max-time 15 -X POST "\${RUNIX_URL}/api/automation/nodes" \\
        -H "Content-Type: application/json" \\
        -H "X-Runix-Source: termux_agent" \\
        "\${auth_args[@]}" \\
        -d "\$payload" >/dev/null
}

trap 'termux-wake-unlock 2>/dev/null || true; exit 0' EXIT SIGINT SIGTERM
validate_environment

if command -v termux-wake-lock >/dev/null 2>&1; then
    termux-wake-lock 2>/dev/null || true
fi

if [ "\${1:-}" = "--once" ]; then
    send_heartbeat
    echo "[OK] Heartbeat delivered for \${NODE_ID}."
    exit 0
fi

echo "[RUNIX] Termux heartbeat agent started for \${NODE_ID} (interval: \${INTERVAL_SEC}s)"
while true; do
    send_heartbeat || echo "[WARN] Heartbeat failed; retrying in \${INTERVAL_SEC}s" >&2
    sleep "\$INTERVAL_SEC"
done
`;
}

export function generateDeviceProbeScript(baseUrl: string): string {
  const safeBase = sanitizeBaseUrl(baseUrl);
  return `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# Script: runix_device_probe.sh
# Purpose: Read-only hardware & firmware auto-detection probe for Android Termux,
#          ADB/Shizuku, and Ubuntu Linux. Dispatches results to Runix Forge
#          /api/automation/dispatch (action: calibrate_device) and prints the
#          recommended calibration profile.
# ==============================================================================

set -euo pipefail

export PREFIX="\${PREFIX:-/data/data/com.termux/files/usr}"
export HOME="\${HOME:-/data/data/com.termux/files/home}"
RUNIX_URL="\${RUNIX_URL:-${safeBase}}"
NODE_ID="\${RUNIX_NODE_ID:-\$(hostname 2>/dev/null | tr -cd 'a-zA-Z0-9._-' || echo android-node)}"
AUTH_TOKEN="\${RUNIX_AUTOMATION_TOKEN:-}"
AUTO_REGISTER="\${RUNIX_AUTO_REGISTER:-true}"

validate_environment() {
    for bin in curl jq; do
        if ! command -v "\$bin" >/dev/null 2>&1; then
            echo "[ERR] Missing binary: \$bin. Install via: pkg install curl jq -y" >&2
            exit 127
        fi
    done
}

collect_probe() {
    echo "arch=\$(uname -m 2>/dev/null || echo unknown)"
    uname -a 2>/dev/null || true
    echo "cores=\$(nproc 2>/dev/null || echo 4)"
    if [ -r /proc/meminfo ]; then
        grep -m1 '^MemTotal:' /proc/meminfo || true
    fi
    if command -v getprop >/dev/null 2>&1; then
        getprop | grep -E '^\\[(ro\\.product\\.(manufacturer|model|device|cpu\\.abi)|ro\\.soc\\.model|ro\\.board\\.platform|ro\\.hardware|ro\\.build\\.version\\.(release|sdk|security_patch)|ro\\.build\\.display\\.id|ro\\.boot\\.flash\\.locked)\\]:' || true
    fi
    if [ -r /sys/class/thermal/thermal_zone0/temp ]; then
        echo "thermal_raw=\$(cat /sys/class/thermal/thermal_zone0/temp 2>/dev/null || echo '')"
    fi
    if command -v termux-battery-status >/dev/null 2>&1; then
        local bjson
        bjson="\$(termux-battery-status 2>/dev/null || echo '{}')"
        echo "battery_percent=\$(echo "\$bjson" | jq -r '.percentage // empty')"
        echo "charging=\$(echo "\$bjson" | jq -r '.status // empty')"
    fi
}

validate_environment
PROBE_TEXT="\$(collect_probe)"

AUTH_ARGS=()
if [ -n "\$AUTH_TOKEN" ]; then
    AUTH_ARGS=(-H "Authorization: Bearer \${AUTH_TOKEN}")
fi

REQ_BODY="\$(jq -n \\
    --arg nodeId "\$NODE_ID" \\
    --arg probeText "\$PROBE_TEXT" \\
    --argjson autoRegister "\$AUTO_REGISTER" \\
    '{action: "calibrate_device", idempotencyKey: ("cal_" + \$nodeId + "_" + (now|floor|tostring)), source: "device_probe", payload: {nodeId: \$nodeId, autoRegister: \$autoRegister, probeText: \$probeText}}')"

curl -sS --max-time 20 -X POST "\${RUNIX_URL}/api/automation/dispatch" \\
    -H "Content-Type: application/json" \\
    -H "X-Runix-Source: device_probe" \\
    "\${AUTH_ARGS[@]}" \\
    -d "\$REQ_BODY" | jq '{ok, exitCode, summary, taskerVars, profile: .result.calibration.profileLabel, warnings: .result.calibration.warnings}'
`;
}

export function generateAdbHarnessScript(baseUrl: string): string {
  const safeBase = sanitizeBaseUrl(baseUrl);
  return `#!/usr/bin/env bash
# ==============================================================================
# Script: runix_adb_harness.sh
# Integration: ADB / CI / Android Instrumentation / UI Automator
# Target: Any USB or Wireless-ADB connected Android 10+ device
# ==============================================================================

set -euo pipefail

RUNIX_URL="\${RUNIX_URL:-${safeBase}}"
TARGET_TAB="\${1:-automation}"
IDEMPOTENCY_KEY="\${2:-adb_ci_\$(date -u +%Y%m%d_%H%M%S)}"

validate_environment() {
    for bin in adb curl jq; do
        if ! command -v "\$bin" >/dev/null 2>&1; then
            echo "[ERR] Missing host binary: \$bin" >&2
            exit 127
        fi
    done
    if ! adb get-state >/dev/null 2>&1; then
        echo "[ERR] No ADB device connected. Run: adb connect <ip>:<port>" >&2
        exit 1
    fi
}

validate_environment

echo "[1/3] Querying device metadata over ADB..."
MODEL="\$(adb shell getprop ro.product.model | tr -d '\\r')"
SDK="\$(adb shell getprop ro.build.version.sdk | tr -d '\\r')"
BATT="\$(adb shell dumpsys battery | awk '/level:/{print \$2}' | tr -d '\\r')"
echo "      Device: \$MODEL (SDK \$SDK, Battery \${BATT}%)"

echo "[2/3] Sending idempotent automation probe to Runix Forge..."
RESP="\$(curl -sS --max-time 20 -X POST "\${RUNIX_URL}/api/automation/dispatch" \\
    -H "Content-Type: application/json" \\
    -d "\$(jq -n --arg m "\$MODEL" --arg s "\$SDK" --arg b "\$BATT" --arg k "\$IDEMPOTENCY_KEY" \\
        '{action:"health_probe",idempotencyKey:\$k,source:"adb_harness",payload:{model:\$m,sdk:\$s,battery:\$b}}')")"
echo "\$RESP" | jq '{ok, exitCode, status, digest, deduplicated}'

echo "[3/3] Launching Runix Forge on device via Android VIEW Intent..."
adb shell am start -a android.intent.action.VIEW -d "\${RUNIX_URL}/?tab=\${TARGET_TAB}&source=adb"
echo "[PASS] ADB automation harness completed cleanly."
`;
}

export function generateShizukuBridgeScript(baseUrl: string): string {
  const safeBase = sanitizeBaseUrl(baseUrl);
  return `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# Script: runix_shizuku_bridge.sh
# Integration: Shizuku (rish) non-root privileged Android shell bridge
# Prerequisites: Shizuku running + rish/rish_shizuku.dex in $PATH
# ==============================================================================

set -euo pipefail

export PREFIX="\${PREFIX:-/data/data/com.termux/files/usr}"
RUNIX_URL="\${RUNIX_URL:-${safeBase}}"

validate_environment() {
    for bin in rish curl jq; do
        if ! command -v "\$bin" >/dev/null 2>&1; then
            echo "[ERR] Missing prerequisite: \$bin" >&2
            exit 127
        fi
    done
}

validate_environment

echo "[SHIZUKU] Collecting privileged read-only device state..."
THERMAL="\$(rish -c 'cat /sys/class/thermal/thermal_zone0/temp 2>/dev/null || echo 0' | tr -d '\\r')"
ANDROID_VER="\$(rish -c 'getprop ro.build.version.release' | tr -d '\\r')"
MODEL="\$(rish -c 'getprop ro.product.model' | tr -d '\\r')"

PAYLOAD="\$(jq -n --arg model "\$MODEL" --arg ver "\$ANDROID_VER" --arg thermal "\$THERMAL" \\
    '{action:"health_probe",idempotencyKey:("shizuku_" + (now|floor|tostring)),source:"shizuku_rish",payload:{model:\$model,androidVersion:\$ver,thermalRaw:\$thermal}}')"

curl -sS --max-time 20 -X POST "\${RUNIX_URL}/api/automation/dispatch" \\
    -H "Content-Type: application/json" \\
    -H "X-Runix-Source: shizuku_rish" \\
    -d "\$PAYLOAD" | jq .
`;
}

export function generateOpenApiSpec(baseUrl: string): string {
  const safeBase = sanitizeBaseUrl(baseUrl);
  return JSON.stringify(
    {
      openapi: "3.1.0",
      info: {
        title: "Runix Forge Android Automation Bridge API",
        version: "2.4.0",
        description:
          "Idempotent HTTP/JSON webhook interface for Tasker, MacroDroid, Termux:Tasker, Shizuku, ADB harnesses, and Home Assistant.",
      },
      servers: [{ url: safeBase }],
      paths: {
        "/api/automation/dispatch": {
          get: {
            summary: "Discover supported automation actions and POSIX exit codes",
            responses: {
              "200": { description: "Automation bridge capability manifest" },
            },
          },
          post: {
            summary: "Execute an idempotent automation action",
            requestBody: {
              required: true,
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    required: ["action"],
                    properties: {
                      action: {
                        type: "string",
                        enum: AUTOMATION_ACTIONS.map((a) => a.id),
                      },
                      idempotencyKey: {
                        type: "string",
                        description: "Deduplication key enforcing f(f(x)) = f(x)",
                      },
                      source: {
                        type: "string",
                        example: "tasker",
                      },
                      payload: {
                        type: "object",
                      },
                    },
                  },
                },
              },
            },
            responses: {
              "200": { description: "Execution receipt with POSIX exitCode and SHA-256 digest" },
              "400": { description: "Invalid action or malformed payload (exitCode 64)" },
              "422": { description: "Invariant validation failure (exitCode 2)" },
            },
          },
        },
        "/api/automation/export": {
          get: {
            summary: "Download Android automation framework profile or script",
            parameters: [
              {
                name: "format",
                in: "query",
                required: true,
                schema: {
                  type: "string",
                  enum: [
                    "tasker_xml",
                    "macrodroid_json",
                    "termux_tasker_sh",
                    "termux_widget_sh",
                    "termux_agent_sh",
                    "device_probe_sh",
                    "adb_harness_sh",
                    "shizuku_bridge_sh",
                    "openapi_json",
                    "tailscale_setup_sh",
                    "tailscale_android_sh",
                    "tailscale_acl_json",
                    "tailscale_pty_bridge_sh",
                    "mcp_config_json",
                    "mcp_stdio_mjs",
                    "twa_manifest_json",
                    "kotlin_bridge_kt",
                  ],
                },
              },
            ],
            responses: {
              "200": { description: "Downloadable automation artifact" },
            },
          },
        },
      },
    },
    null,
    2
  );
}
