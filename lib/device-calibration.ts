export interface DetectedHardwareSnapshot {
  source: "browser_probe" | "shell_probe" | "hybrid";
  detectedAt: string;
  deviceModel: string | null;
  manufacturer: string | null;
  deviceCodename: string | null;
  platform: "termux_arm64" | "android_adb" | "ubuntu_x86_64" | "other";
  osName: string;
  osVersion: string | null;
  architecture: string;
  bitness: string | null;
  cpuCores: number | null;
  ramGb: number | null;
  gpuRenderer: string | null;
  gpuVendor: string | null;
  screenInfo: string | null;
  touchPoints: number | null;
  socOrHardware: string | null;
  androidSdk: number | null;
  securityPatch: string | null;
  firmwareBuildId: string | null;
  kernelVersion: string | null;
  bootloaderLocked: boolean | null;
  batteryPercent: number | null;
  batteryCharging: boolean | null;
  thermalC: number | null;
  networkType: string | null;
  saveData: boolean | null;
  isStandalonePwa: boolean;
  benchmark?: {
    computeOpsMs: number;
    sha256Ms: number;
    jsonRoundtripMs: number;
    score: number;
    tier: "flagship" | "balanced" | "constrained";
  };
}

export interface CalibrationRecommendation {
  profileId: string;
  profileLabel: string;
  deviceClass: "flagship_arm64" | "balanced_arm64" | "constrained_arm64" | "linux_x86_64" | "generic_posix";
  summary: string;
  cpuAffinityMask: string;
  workerThreads: number;
  sqliteMmapMb: number;
  sqliteCacheMb: number;
  thermalThrottleC: number;
  thermalCriticalC: number;
  wireguardMtu: number;
  edgeBatchSize: number;
  gpuOffloadLayers: number;
  pollingIntervalSec: number;
  wakeLockPolicy: "scoped_per_task" | "acquire_on_charge" | "not_required";
  optimizations: Array<{
    parameter: string;
    value: string;
    reason: string;
  }>;
  warnings: string[];
  calibrationScript: string;
}

function cleanStr(value: string | undefined | null, maxLen = 120): string | null {
  if (!value) return null;
  const trimmed = value.replace(/\r/g, "").trim();
  if (!trimmed || trimmed === "unknown" || trimmed === "null") return null;
  return trimmed.slice(0, maxLen);
}

/**
 * Safely parse Android `getprop`, `uname -a`, `/proc/meminfo`, `/proc/cpuinfo`,
 * and Termux thermal/battery snippets without executing any shell code.
 */
export function parseShellProbeOutput(rawText: string): Partial<DetectedHardwareSnapshot> {
  const result: Partial<DetectedHardwareSnapshot> = { source: "shell_probe" };
  if (!rawText || typeof rawText !== "string") return result;

  const text = rawText.slice(0, 65536);
  const props = new Map<string, string>();

  // Parse Android getprop format: [ro.product.model]: [SM-X810]
  const propRegex = /^\s*\[([^\]]+)\]:\s*\[([^\]]*)\]\s*$/gm;
  let match: RegExpExecArray | null;
  while ((match = propRegex.exec(text)) !== null) {
    props.set(match[1].trim(), match[2].trim());
  }

  // Also parse simple KEY=VALUE lines emitted by runix_device_probe.sh
  const kvRegex = /^\s*([A-Za-z0-9_.-]+)\s*[:=]\s*(.+)\s*$/gm;
  while ((match = kvRegex.exec(text)) !== null) {
    const key = match[1].trim().toLowerCase();
    const val = match[2].trim().replace(/^["']|["']$/g, "");
    if (!props.has(key)) {
      props.set(key, val);
    }
  }

  const getProp = (...keys: string[]): string | null => {
    for (const k of keys) {
      const val = props.get(k) ?? props.get(k.toLowerCase());
      const cleaned = cleanStr(val);
      if (cleaned) return cleaned;
    }
    return null;
  };

  result.deviceModel = getProp("ro.product.model", "ro.product.vendor.model", "model");
  result.manufacturer = getProp(
    "ro.product.manufacturer",
    "ro.product.vendor.manufacturer",
    "manufacturer"
  );
  result.deviceCodename = getProp("ro.product.device", "ro.product.name", "device");
  result.socOrHardware = getProp(
    "ro.soc.model",
    "ro.board.platform",
    "ro.hardware",
    "soc",
    "hardware"
  );

  const abi = getProp("ro.product.cpu.abi", "arch", "machine");
  if (abi) {
    if (/arm64|aarch64/i.test(abi)) result.architecture = "aarch64";
    else if (/x86_64|amd64/i.test(abi)) result.architecture = "x86_64";
    else if (/arm/i.test(abi)) result.architecture = "armv7l";
    else result.architecture = abi;
  }

  const androidRelease = getProp("ro.build.version.release", "android_version");
  if (androidRelease) {
    result.osName = "Android";
    result.osVersion = androidRelease;
    result.platform = props.has("termux_version") || /termux/i.test(text)
      ? "termux_arm64"
      : "android_adb";
  }

  const sdkStr = getProp("ro.build.version.sdk", "sdk");
  if (sdkStr && /^\d+$/.test(sdkStr)) {
    const sdkNum = Number(sdkStr);
    if (sdkNum >= 16 && sdkNum <= 45) result.androidSdk = sdkNum;
  }

  result.securityPatch = getProp("ro.build.version.security_patch", "security_patch");
  result.firmwareBuildId = getProp(
    "ro.build.display.id",
    "ro.build.id",
    "ro.system.build.id",
    "build_id"
  );

  const lockState = getProp("ro.boot.flash.locked", "ro.boot.verifiedbootstate");
  if (lockState !== null) {
    if (lockState === "1" || /green/i.test(lockState)) result.bootloaderLocked = true;
    else if (lockState === "0" || /orange|unlocked/i.test(lockState)) {
      result.bootloaderLocked = false;
    }
  }

  // Parse Linux uname line
  const unameMatch = text.match(/\bLinux\s+\S+\s+([0-9]+\.[0-9]+\.[0-9A-Za-z._+-]+)/);
  if (unameMatch) {
    result.kernelVersion = cleanStr(unameMatch[1], 80);
    if (!result.osName && /ubuntu|debian|linux/i.test(text)) {
      result.osName = /ubuntu/i.test(text) ? "Ubuntu Linux" : "Linux";
      result.platform =
        /aarch64|arm64/i.test(text) && /termux|android/i.test(text)
          ? "termux_arm64"
          : /x86_64|amd64/i.test(text)
          ? "ubuntu_x86_64"
          : "other";
    }
  } else {
    const kProp = getProp("kernel", "kernel_version");
    if (kProp) result.kernelVersion = kProp;
  }

  // Parse /proc/meminfo MemTotal: 11732456 kB
  const memMatch = text.match(/MemTotal:\s+(\d+)\s*kB/i);
  if (memMatch) {
    const kb = Number(memMatch[1]);
    if (Number.isFinite(kb) && kb > 0) {
      result.ramGb = Math.round((kb / (1024 * 1024)) * 10) / 10;
    }
  } else {
    const ramStr = getProp("ram_gb", "mem_gb");
    if (ramStr && Number.isFinite(Number(ramStr))) {
      result.ramGb = Math.round(Number(ramStr) * 10) / 10;
    }
  }

  // Parse CPU core count from /proc/cpuinfo processor lines or explicit key
  const procLines = text.match(/^\s*processor\s*:\s*\d+/gim);
  if (procLines && procLines.length > 0) {
    result.cpuCores = procLines.length;
  } else {
    const coreStr = getProp("cores", "cpu_cores", "nproc");
    if (coreStr && /^\d+$/.test(coreStr)) {
      result.cpuCores = Math.min(256, Math.max(1, Number(coreStr)));
    }
  }

  // Parse thermal millidegrees or degrees C
  const thermStr = getProp("thermal_c", "thermal_raw", "thermal");
  if (thermStr && Number.isFinite(Number(thermStr))) {
    const raw = Number(thermStr);
    const celsius = raw > 1000 ? raw / 1000 : raw;
    if (celsius >= -10 && celsius <= 120) {
      result.thermalC = Math.round(celsius * 10) / 10;
    }
  }

  // Parse battery percentage
  const battStr = getProp("battery_percent", "battery", "percentage", "level");
  if (battStr && Number.isFinite(Number(battStr))) {
    const batt = Number(battStr);
    if (batt >= 0 && batt <= 100) result.batteryPercent = Math.round(batt);
  }

  const chargingStr = getProp("charging", "status");
  if (chargingStr) {
    if (/true|charging|full/i.test(chargingStr)) result.batteryCharging = true;
    else if (/false|discharging|unplugged/i.test(chargingStr)) result.batteryCharging = false;
  }

  return result;
}

export function mergeHardwareSnapshots(
  base: DetectedHardwareSnapshot,
  overlay: Partial<DetectedHardwareSnapshot>
): DetectedHardwareSnapshot {
  const merged: DetectedHardwareSnapshot = {
    ...base,
    source: base.source === "browser_probe" && overlay.source === "shell_probe" ? "hybrid" : base.source,
    detectedAt: new Date().toISOString(),
  };

  for (const key of Object.keys(overlay) as Array<keyof DetectedHardwareSnapshot>) {
    if (key === "source" || key === "detectedAt") continue;
    const val = overlay[key];
    if (val !== undefined && val !== null && val !== "") {
      (merged as unknown as Record<string, unknown>)[key] = val;
    }
  }

  return merged;
}

export function buildCalibrationProfile(
  snapshot: DetectedHardwareSnapshot
): CalibrationRecommendation {
  const arch = (snapshot.architecture || "unknown").toLowerCase();
  const soc = (snapshot.socOrHardware || "").toLowerCase();
  const model = (snapshot.deviceModel || "").toLowerCase();
  const gpu = (snapshot.gpuRenderer || "").toLowerCase();
  const cores = snapshot.cpuCores ?? 4;
  const ramGb = snapshot.ramGb ?? 6;
  const isAndroidLike =
    snapshot.platform === "termux_arm64" ||
    snapshot.platform === "android_adb" ||
    /android/i.test(snapshot.osName);
  const isArm64 = /arm64|aarch64/.test(arch);
  const isX64 = /x86_64|amd64/.test(arch);

  const isFlagshipSnapdragon =
    /sm8550|sm8650|kalama|pineapple|8 gen 2|8 gen 3|tab s9|sm-x810|sm-x910|adreno.*740|adreno.*750/.test(
      `${soc} ${model} ${gpu}`
    );

  let deviceClass: CalibrationRecommendation["deviceClass"] = "generic_posix";
  let profileId = "posix_generic_safe";
  let profileLabel = "Universal POSIX Safe Profile";
  let summary =
    "Conservative defaults chosen because silicon/SoC identifiers were not fully exposed. Run the Termux/ADB probe script for firmware-exact tuning.";

  let cpuAffinityMask = "0x0F";
  let workerThreads = Math.max(1, Math.min(4, Math.floor(cores / 2)));
  let sqliteMmapMb = 64;
  let sqliteCacheMb = 16;
  let thermalThrottleC = 43.0;
  let thermalCriticalC = 46.0;
  let wireguardMtu = 1420;
  let edgeBatchSize = 128;
  let gpuOffloadLayers = 0;
  let pollingIntervalSec = 45;
  let wakeLockPolicy: CalibrationRecommendation["wakeLockPolicy"] = "scoped_per_task";

  if (isFlagshipSnapdragon || (isAndroidLike && isArm64 && ramGb >= 8 && cores >= 8)) {
    deviceClass = "flagship_arm64";
    profileId = "arm64_flagship_biglittle";
    profileLabel = "Flagship ARM64 big.LITTLE (Adreno / Knox-Aware)";
    summary =
      "Pins compute workers to performance cores (mask 0xF0), protects against Knox thermal throttling, and scales SQLite MMAP to high-RAM bare-metal Termux.";
    cpuAffinityMask = "0xF0";
    workerThreads = Math.max(2, Math.min(4, cores - 4));
    sqliteMmapMb = ramGb >= 11 ? 256 : 128;
    sqliteCacheMb = ramGb >= 11 ? 64 : 32;
    thermalThrottleC = 41.5;
    thermalCriticalC = 44.0;
    edgeBatchSize = gpu.includes("adreno") ? 512 : 256;
    gpuOffloadLayers = gpu.includes("adreno") ? 33 : 0;
    pollingIntervalSec = snapshot.batteryCharging ? 15 : 30;
    wakeLockPolicy = "scoped_per_task";
  } else if (isAndroidLike && isArm64 && ramGb >= 5) {
    deviceClass = "balanced_arm64";
    profileId = "arm64_midrange_balanced";
    profileLabel = "Android ARM64 Balanced Profile";
    summary =
      "Balances responsiveness and battery survivability across mid-tier ARM64 devices with bounded SQLite MMAP and moderate worker concurrency.";
    cpuAffinityMask = cores >= 8 ? "0xC0" : "0x0F";
    workerThreads = Math.max(1, Math.min(3, Math.floor(cores / 3)));
    sqliteMmapMb = 128;
    sqliteCacheMb = 32;
    thermalThrottleC = 41.0;
    thermalCriticalC = 43.5;
    edgeBatchSize = 256;
    gpuOffloadLayers = 0;
    pollingIntervalSec = snapshot.batteryCharging ? 30 : 60;
    wakeLockPolicy = "scoped_per_task";
  } else if (isAndroidLike) {
    deviceClass = "constrained_arm64";
    profileId = "arm64_low_mem_saver";
    profileLabel = "Android Low-Memory / Battery Saver";
    summary =
      "Minimizes memory pressure and background wakeups to avoid Android LMK (low-memory killer) kills on devices with limited RAM.";
    cpuAffinityMask = cores >= 4 ? "0x0C" : "0x03";
    workerThreads = 1;
    sqliteMmapMb = 32;
    sqliteCacheMb = 8;
    thermalThrottleC = 40.0;
    thermalCriticalC = 42.5;
    edgeBatchSize = 64;
    gpuOffloadLayers = 0;
    pollingIntervalSec = 120;
    wakeLockPolicy = "acquire_on_charge";
  } else if (isX64 && !isAndroidLike) {
    deviceClass = "linux_x86_64";
    profileId = "linux_x86_64_master";
    profileLabel = "x86_64 Linux Master Host";
    summary =
      "Unlocks multi-threaded worker pools, larger SQLite WAL memory maps, and continuous polling for AC-powered master hosts.";
    cpuAffinityMask = cores >= 8 ? "0xFF" : cores >= 4 ? "0x0F" : "0x03";
    workerThreads = Math.max(2, Math.min(12, cores - 2));
    sqliteMmapMb = ramGb >= 16 ? 512 : 256;
    sqliteCacheMb = ramGb >= 16 ? 128 : 64;
    thermalThrottleC = 78.0;
    thermalCriticalC = 88.0;
    edgeBatchSize = 512;
    gpuOffloadLayers = 0;
    pollingIntervalSec = 10;
    wakeLockPolicy = "not_required";
  }

  // Dynamic calibration adjustments from live network, battery, and thermal state
  if (snapshot.saveData || /2g|3g|cellular/i.test(snapshot.networkType || "")) {
    wireguardMtu = 1380;
    pollingIntervalSec = Math.max(pollingIntervalSec, 60);
  }
  if (snapshot.batteryPercent !== null && snapshot.batteryPercent < 25 && !snapshot.batteryCharging) {
    pollingIntervalSec = Math.max(pollingIntervalSec, 120);
    workerThreads = Math.max(1, workerThreads - 1);
    edgeBatchSize = Math.min(edgeBatchSize, 128);
  }
  if (snapshot.thermalC !== null && snapshot.thermalC >= thermalThrottleC) {
    workerThreads = Math.max(1, workerThreads - 1);
    edgeBatchSize = Math.max(64, Math.floor(edgeBatchSize / 2));
  }

  const warnings: string[] = [];
  if (snapshot.bootloaderLocked === false) {
    warnings.push(
      "Bootloader reports unlocked state. Verify binary signatures before running autonomous scripts."
    );
  }
  if (snapshot.thermalC !== null && snapshot.thermalC >= thermalThrottleC) {
    warnings.push(
      `Live temperature (${snapshot.thermalC}°C) is at or above throttle threshold (${thermalThrottleC}°C). Workers scaled down.`
    );
  }
  if (snapshot.batteryPercent !== null && snapshot.batteryPercent < 25 && !snapshot.batteryCharging) {
    warnings.push(
      `Battery is at ${snapshot.batteryPercent}% and discharging. Polling interval widened to conserve power.`
    );
  }
  if (snapshot.securityPatch) {
    const patchTime = Date.parse(snapshot.securityPatch);
    if (Number.isFinite(patchTime) && Date.now() - patchTime > 180 * 86_400_000) {
      warnings.push(
        `Firmware security patch (${snapshot.securityPatch}) is older than 6 months. Check for OEM firmware updates.`
      );
    }
  }
  if (!snapshot.socOrHardware && !snapshot.firmwareBuildId) {
    warnings.push(
      "Browser privacy caps firmware/SoC identifiers. Run the Termux/ADB Probe Script to import exact build & thermal telemetry."
    );
  }

  const optimizations: CalibrationRecommendation["optimizations"] = [
    {
      parameter: "CPU Affinity Mask",
      value: cpuAffinityMask,
      reason: isAndroidLike
        ? "Avoids scheduling jitter by keeping heavy workers on performance cores."
        : "Binds worker threads cleanly across available logical cores.",
    },
    {
      parameter: "Worker Threads",
      value: `${workerThreads} thread(s)`,
      reason: `Sized for ${cores} detected core(s) and live thermal/battery headroom.`,
    },
    {
      parameter: "SQLite WAL MMAP",
      value: `${sqliteMmapMb} MB (cache ${sqliteCacheMb} MB)`,
      reason: `Scaled to ~${ramGb} GB RAM to balance throughput against memory kills.`,
    },
    {
      parameter: "Thermal Envelope",
      value: `Throttle ${thermalThrottleC}°C / Critical ${thermalCriticalC}°C`,
      reason: isAndroidLike
        ? "Stays beneath mobile OEM/Knox downclocking thresholds."
        : "Matches desktop/laptop sustained cooling envelope.",
    },
    {
      parameter: "WireGuard MTU",
      value: `${wireguardMtu} bytes`,
      reason:
        wireguardMtu <= 1380
          ? "Clamped conservatively for cellular/save-data links to avoid fragmentation."
          : "Prevents UDP fragmentation across carrier CGNAT and VPN hops.",
    },
    {
      parameter: "Edge Inference Batch",
      value:
        gpuOffloadLayers > 0
          ? `batch ${edgeBatchSize} (${gpuOffloadLayers} GPU layers)`
          : `batch ${edgeBatchSize} (CPU-only)`,
      reason:
        gpuOffloadLayers > 0
          ? "Detected Adreno GPU renderer suitable for OpenCL layer offloading."
          : "No verified mobile OpenCL offload GPU detected; tuned for CPU stability.",
    },
    {
      parameter: "Heartbeat Interval",
      value: `${pollingIntervalSec}s`,
      reason: "Balances fleet visibility with battery and radio duty-cycle cost.",
    },
    {
      parameter: "Wake-Lock Policy",
      value: wakeLockPolicy,
      reason: isAndroidLike
        ? "Releases Termux wake-locks cleanly via signal trap to prevent battery drain."
        : "Host OS does not use Android Doze wake-locks.",
    },
  ];

  const shebang = isAndroidLike
    ? "#!/data/data/com.termux/files/usr/bin/bash"
    : "#!/usr/bin/env bash";

  const calibrationScript = `${shebang}
# ==============================================================================
# Runix Forge Auto-Calibrated Runtime Profile
# Profile: ${profileLabel} (${profileId})
# Device:  ${[snapshot.manufacturer, snapshot.deviceModel].filter(Boolean).join(" ") || "Auto-Detected Node"} (${snapshot.architecture})
# OS/FW:   ${snapshot.osName} ${snapshot.osVersion || ""} ${snapshot.firmwareBuildId ? `[${snapshot.firmwareBuildId}]` : ""}
# Generated: ${snapshot.detectedAt}
# Invariant: f(f(x)) = f(x)
# ==============================================================================

set -euo pipefail

export PREFIX="\${PREFIX:-${isAndroidLike ? "/data/data/com.termux/files/usr" : "/usr"}}"
export HOME="\${HOME:-${isAndroidLike ? "/data/data/com.termux/files/home" : "$HOME"}}"
export RUNIX_PROFILE_ID="${profileId}"
export RUNIX_CPU_AFFINITY="${cpuAffinityMask}"
export RUNIX_WORKER_THREADS="${workerThreads}"
export RUNIX_SQLITE_MMAP_BYTES="${sqliteMmapMb * 1024 * 1024}"
export RUNIX_SQLITE_CACHE_KB="${sqliteCacheMb * 1024}"
export RUNIX_THERMAL_THROTTLE_C="${thermalThrottleC}"
export RUNIX_THERMAL_CRITICAL_C="${thermalCriticalC}"
export RUNIX_WIREGUARD_MTU="${wireguardMtu}"
export RUNIX_EDGE_BATCH_SIZE="${edgeBatchSize}"
export RUNIX_GPU_OFFLOAD_LAYERS="${gpuOffloadLayers}"
export RUNIX_HEARTBEAT_SEC="${pollingIntervalSec}"
export RUNIX_WAKE_LOCK_POLICY="${wakeLockPolicy}"

CONFIG_DIR="\${HOME}/.yggdrasil/config"
CONFIG_FILE="\${CONFIG_DIR}/calibrated.env"

validate_environment() {
    mkdir -p "\$CONFIG_DIR"
    chmod 700 "\$CONFIG_DIR"
}

write_profile_atomically() {
    local tmp_file="\${CONFIG_FILE}.tmp.\$\$"
    cat > "\$tmp_file" << 'EOF'
RUNIX_PROFILE_ID=${profileId}
RUNIX_CPU_AFFINITY=${cpuAffinityMask}
RUNIX_WORKER_THREADS=${workerThreads}
RUNIX_SQLITE_MMAP_BYTES=${sqliteMmapMb * 1024 * 1024}
RUNIX_SQLITE_CACHE_KB=${sqliteCacheMb * 1024}
RUNIX_THERMAL_THROTTLE_C=${thermalThrottleC}
RUNIX_THERMAL_CRITICAL_C=${thermalCriticalC}
RUNIX_WIREGUARD_MTU=${wireguardMtu}
RUNIX_EDGE_BATCH_SIZE=${edgeBatchSize}
RUNIX_GPU_OFFLOAD_LAYERS=${gpuOffloadLayers}
RUNIX_HEARTBEAT_SEC=${pollingIntervalSec}
RUNIX_WAKE_LOCK_POLICY=${wakeLockPolicy}
EOF
    chmod 600 "\$tmp_file"
    mv "\$tmp_file" "\$CONFIG_FILE"
}

trap 'exit 0' EXIT SIGINT SIGTERM
validate_environment
write_profile_atomically

if command -v sqlite3 >/dev/null 2>&1 && [ -f "\${HOME}/.yggdrasil/state/tasks.db" ]; then
    sqlite3 "\${HOME}/.yggdrasil/state/tasks.db" \\
        "PRAGMA journal_mode=WAL; PRAGMA mmap_size=${sqliteMmapMb * 1024 * 1024}; PRAGMA cache_size=-${sqliteCacheMb * 1024};" >/dev/null || true
fi

if command -v wg >/dev/null 2>&1 && ip link show wg0 >/dev/null 2>&1; then
    ip link set dev wg0 mtu "${wireguardMtu}" 2>/dev/null || true
fi

echo "[RUNIX] Applied calibrated profile: ${profileId} (mask=${cpuAffinityMask}, threads=${workerThreads}, mmap=${sqliteMmapMb}MB, mtu=${wireguardMtu})"
`;

  return {
    profileId,
    profileLabel,
    deviceClass,
    summary,
    cpuAffinityMask,
    workerThreads,
    sqliteMmapMb,
    sqliteCacheMb,
    thermalThrottleC,
    thermalCriticalC,
    wireguardMtu,
    edgeBatchSize,
    gpuOffloadLayers,
    pollingIntervalSec,
    wakeLockPolicy,
    optimizations,
    warnings,
    calibrationScript,
  };
}

/**
 * Real-time client browser hardware detection using standards APIs only.
 */
export async function detectBrowserHardware(): Promise<DetectedHardwareSnapshot> {
  if (typeof window === "undefined") {
    return {
      source: "browser_probe",
      detectedAt: new Date().toISOString(),
      deviceModel: null,
      manufacturer: null,
      deviceCodename: null,
      platform: "other",
      osName: "Server",
      osVersion: null,
      architecture: "unknown",
      bitness: null,
      cpuCores: null,
      ramGb: null,
      gpuRenderer: null,
      gpuVendor: null,
      screenInfo: null,
      touchPoints: null,
      socOrHardware: null,
      androidSdk: null,
      securityPatch: null,
      firmwareBuildId: null,
      kernelVersion: null,
      bootloaderLocked: null,
      batteryPercent: null,
      batteryCharging: null,
      thermalC: null,
      networkType: null,
      saveData: null,
      isStandalonePwa: false,
    };
  }

  const nav = navigator as Navigator & {
    deviceMemory?: number;
    userAgentData?: {
      platform?: string;
      mobile?: boolean;
      getHighEntropyValues?: (
        hints: string[]
      ) => Promise<{
        architecture?: string;
        bitness?: string;
        model?: string;
        platform?: string;
        platformVersion?: string;
      }>;
    };
    getBattery?: () => Promise<{ level: number; charging: boolean }>;
    connection?: { effectiveType?: string; saveData?: boolean };
  };

  let architecture = "unknown";
  let bitness: string | null = null;
  let deviceModel: string | null = null;
  let osName = nav.userAgent.includes("Android")
    ? "Android"
    : nav.userAgent.includes("Linux")
    ? "Linux"
    : nav.userAgent.includes("Windows")
    ? "Windows"
    : nav.userAgent.includes("Mac")
    ? "macOS"
    : "Unknown OS";
  let osVersion: string | null = null;

  if (nav.userAgentData?.getHighEntropyValues) {
    try {
      const high = await nav.userAgentData.getHighEntropyValues([
        "architecture",
        "bitness",
        "model",
        "platform",
        "platformVersion",
      ]);
      if (high.architecture) architecture = high.architecture;
      if (high.bitness) bitness = high.bitness;
      if (high.model) deviceModel = cleanStr(high.model);
      if (high.platform) osName = high.platform;
      if (high.platformVersion) osVersion = cleanStr(high.platformVersion);
    } catch {
      /* ignore restricted UA-CH */
    }
  }

  if (architecture === "unknown") {
    const ua = nav.userAgent;
    if (/aarch64|arm64/i.test(ua) || (osName === "Android" && /Android\s+(?:[89]|1\d)/i.test(ua))) {
      architecture = "aarch64";
    } else if (/x86_64|win64|wow64|amd64/i.test(ua)) {
      architecture = "x86_64";
    }
  } else if (architecture === "arm" && bitness === "64") {
    architecture = "aarch64";
  } else if (architecture === "x86" && bitness === "64") {
    architecture = "x86_64";
  }

  if (!osVersion) {
    const androidVer = nav.userAgent.match(/Android\s+([0-9.]+)/i);
    if (androidVer) osVersion = androidVer[1];
  }

  // Probe WebGL renderer/vendor for GPU identification
  let gpuRenderer: string | null = null;
  let gpuVendor: string | null = null;
  try {
    const canvas = document.createElement("canvas");
    const gl =
      (canvas.getContext("webgl") as WebGLRenderingContext | null) ||
      (canvas.getContext("experimental-webgl") as WebGLRenderingContext | null);
    if (gl) {
      const debugInfo = gl.getExtension("WEBGL_debug_renderer_info");
      if (debugInfo) {
        gpuRenderer = cleanStr(String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || ""));
        gpuVendor = cleanStr(String(gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL) || ""));
      }
      const lose = gl.getExtension("WEBGL_lose_context");
      lose?.loseContext();
    }
  } catch {
    /* ignore WebGL disabled environments */
  }

  let batteryPercent: number | null = null;
  let batteryCharging: boolean | null = null;
  if (typeof nav.getBattery === "function") {
    try {
      const battery = await nav.getBattery();
      batteryPercent = Math.round(battery.level * 100);
      batteryCharging = Boolean(battery.charging);
    } catch {
      /* ignore unsupported battery API */
    }
  }

  const isStandalonePwa =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (nav as Navigator & { standalone?: boolean }).standalone === true;

  const platform: DetectedHardwareSnapshot["platform"] =
    osName === "Android"
      ? "termux_arm64"
      : /x86_64/.test(architecture) && /linux/i.test(osName)
      ? "ubuntu_x86_64"
      : "other";

  return {
    source: "browser_probe",
    detectedAt: new Date().toISOString(),
    deviceModel,
    manufacturer: null,
    deviceCodename: null,
    platform,
    osName,
    osVersion,
    architecture,
    bitness,
    cpuCores: typeof nav.hardwareConcurrency === "number" ? nav.hardwareConcurrency : null,
    ramGb: typeof nav.deviceMemory === "number" ? nav.deviceMemory : null,
    gpuRenderer,
    gpuVendor,
    screenInfo: `${window.screen.width}×${window.screen.height} @${window.devicePixelRatio || 1}x`,
    touchPoints: typeof nav.maxTouchPoints === "number" ? nav.maxTouchPoints : null,
    socOrHardware: null,
    androidSdk: null,
    securityPatch: null,
    firmwareBuildId: null,
    kernelVersion: null,
    bootloaderLocked: null,
    batteryPercent,
    batteryCharging,
    thermalC: null,
    networkType: nav.connection?.effectiveType || null,
    saveData: typeof nav.connection?.saveData === "boolean" ? nav.connection.saveData : null,
    isStandalonePwa,
  };
}

/**
 * Lightweight, non-blocking client compute + crypto + serialization benchmark.
 */
export async function runQuickHardwareBenchmark(): Promise<
  NonNullable<DetectedHardwareSnapshot["benchmark"]>
> {
  // 1. TypedArray floating-point pass
  const t0 = performance.now();
  const data = new Float64Array(65536);
  let acc = 0;
  for (let i = 0; i < data.length; i++) {
    data[i] = Math.sin(i * 0.013) * Math.cos(i * 0.007);
    acc += data[i];
  }
  if (!Number.isFinite(acc)) acc = 0;
  const computeOpsMs = Math.max(0.1, Math.round((performance.now() - t0) * 10) / 10);

  // 2. Web Crypto SHA-256 pass (1 MB buffer)
  const t1 = performance.now();
  const buf = new Uint8Array(262144);
  for (let i = 0; i < buf.length; i += 256) buf[i] = i & 0xff;
  if (typeof crypto !== "undefined" && crypto.subtle) {
    await crypto.subtle.digest("SHA-256", buf);
  }
  const sha256Ms = Math.max(0.1, Math.round((performance.now() - t1) * 10) / 10);

  // 3. JSON serialize/parse pass
  const t2 = performance.now();
  const sample = Array.from({ length: 400 }, (_, i) => ({
    id: `node_${i}`,
    temp: 38.5 + (i % 7) * 0.4,
    ok: i % 2 === 0,
  }));
  const parsed = JSON.parse(JSON.stringify(sample)) as Array<{ id: string }>;
  void parsed.length;
  const jsonRoundtripMs = Math.max(0.1, Math.round((performance.now() - t2) * 10) / 10);

  const totalMs = computeOpsMs + sha256Ms + jsonRoundtripMs;
  const score = Math.max(100, Math.min(10000, Math.round(12000 / Math.max(1.5, totalMs))));
  const tier = score >= 1400 ? "flagship" : score >= 700 ? "balanced" : "constrained";

  return { computeOpsMs, sha256Ms, jsonRoundtripMs, score, tier };
}
