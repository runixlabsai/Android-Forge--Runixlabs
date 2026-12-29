"use client";

import React, { useState, useEffect, useCallback, useMemo, useSyncExternalStore } from "react";
import {
  Cpu,
  ScanSearch,
  Gauge,
  Download,
  Copy,
  Check,
  RefreshCw,
  AlertTriangle,
  ShieldCheck,
  Server,
  Sliders,
} from "lucide-react";
import {
  type CalibrationRecommendation,
  type DetectedHardwareSnapshot,
  buildCalibrationProfile,
  detectBrowserHardware,
  mergeHardwareSnapshots,
  parseShellProbeOutput,
  runQuickHardwareBenchmark,
} from "@/lib/device-calibration";

const STORAGE_KEY = "runix_forge_calibrated_profile_v1";

interface DeviceCalibrationPanelProps {
  onNodeRegistered?: () => void;
}

export function DeviceCalibrationPanel({ onNodeRegistered }: DeviceCalibrationPanelProps) {
  const baseUrl = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "http://127.0.0.1:3000"
  );

  const [snapshot, setSnapshot] = useState<DetectedHardwareSnapshot | null>(null);
  const [isDetecting, setIsDetecting] = useState<boolean>(false);
  const [isBenchmarking, setIsBenchmarking] = useState<boolean>(false);
  const [probeInput, setProbeInput] = useState<string>("");
  const [probeNotice, setProbeNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [isRegistering, setIsRegistering] = useState<boolean>(false);

  const runDetection = useCallback(async (preserveShellOverlay = false) => {
    setIsDetecting(true);
    setProbeNotice(null);
    try {
      const detected = await detectBrowserHardware();
      setSnapshot((prev) => {
        if (preserveShellOverlay && prev && prev.source !== "browser_probe") {
          return mergeHardwareSnapshots(detected, { ...prev, source: "shell_probe" });
        }
        return detected;
      });
    } finally {
      setIsDetecting(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const cached = window.localStorage.getItem(STORAGE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached) as DetectedHardwareSnapshot;
          if (parsed && parsed.detectedAt && active) {
            setSnapshot(parsed);
            return;
          }
        }
      } catch {
        /* ignore unavailable localStorage */
      }
      const detected = await detectBrowserHardware();
      if (active) setSnapshot(detected);
    };
    void init();
    return () => {
      active = false;
    };
  }, []);

  const calibration: CalibrationRecommendation | null = useMemo(
    () => (snapshot ? buildCalibrationProfile(snapshot) : null),
    [snapshot]
  );

  const handleBenchmark = async () => {
    if (!snapshot || isBenchmarking) return;
    setIsBenchmarking(true);
    try {
      const result = await runQuickHardwareBenchmark();
      const updated: DetectedHardwareSnapshot = {
        ...snapshot,
        benchmark: result,
        detectedAt: new Date().toISOString(),
      };
      setSnapshot(updated);
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {
        /* ignore storage quota */
      }
    } finally {
      setIsBenchmarking(false);
    }
  };

  const handleImportProbe = () => {
    if (!probeInput.trim()) {
      setProbeNotice("Paste getprop, uname -a, or /proc/meminfo output first.");
      return;
    }
    const parsed = parseShellProbeOutput(probeInput);
    const hasFields = Object.entries(parsed).some(
      ([k, v]) => k !== "source" && v !== null && v !== undefined && v !== ""
    );
    if (!hasFields) {
      setProbeNotice("No recognizable hardware or firmware properties found in pasted text.");
      return;
    }
    setSnapshot((prev) => {
      const base: DetectedHardwareSnapshot = prev || {
        source: "shell_probe",
        detectedAt: new Date().toISOString(),
        deviceModel: null,
        manufacturer: null,
        deviceCodename: null,
        platform: "android_adb",
        osName: "Android",
        osVersion: null,
        architecture: "aarch64",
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
      const merged = mergeHardwareSnapshots(base, parsed);
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      } catch {
        /* ignore */
      }
      return merged;
    });
    setProbeNotice("Firmware & hardware probe imported and calibration profile updated.");
  };

  const handleSaveAndRegister = async () => {
    if (!snapshot || !calibration) return;
    setIsRegistering(true);
    setSaveNotice(null);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      /* ignore */
    }

    const nodeId = (snapshot.deviceCodename || snapshot.deviceModel || `${snapshot.platform}-node`)
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, "-")
      .replace(/-+/g, "-")
      .slice(0, 48);

    try {
      const res = await fetch("/api/automation/nodes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Runix-Source": "auto_calibration",
          "x-runix-console": "1",
        },
        body: JSON.stringify({
          id: nodeId || "calibrated-device",
          name:
            [snapshot.manufacturer, snapshot.deviceModel].filter(Boolean).join(" ") ||
            `${snapshot.osName} (${snapshot.architecture})`,
          platform: snapshot.platform,
          arch: snapshot.architecture,
          batteryPercent: snapshot.batteryPercent,
          thermalC: snapshot.thermalC,
          wakeLock: calibration.wakeLockPolicy !== "not_required",
          wireguardHandshakeSec: null,
          source: "auto_calibration",
        }),
      });
      if (res.ok) {
        setSaveNotice(`Saved locally and synced node '${nodeId}' to fleet registry.`);
        onNodeRegistered?.();
      } else {
        setSaveNotice("Saved locally (fleet registry rejected update).");
      }
    } catch {
      setSaveNotice("Saved locally (offline — sync when connected).");
    } finally {
      setIsRegistering(false);
    }
  };

  const handleCopy = (text: string, id: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text);
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleDownloadCalibrationScript = () => {
    if (!calibration) return;
    const blob = new Blob([calibration.calibrationScript], { type: "text/x-shellscript" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `runix_calibrated_${calibration.profileId}.sh`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const probeScriptDownloadUrl = `/api/automation/export?format=device_probe_sh&origin=${encodeURIComponent(baseUrl)}`;
  const oneLiner = `curl -fsSL "${baseUrl}/api/automation/export?format=device_probe_sh&origin=${encodeURIComponent(baseUrl)}&download=0" | bash`;

  const identityCards = snapshot
    ? [
        {
          label: "Device & OEM",
          value:
            [snapshot.manufacturer, snapshot.deviceModel].filter(Boolean).join(" ") ||
            "Browser-masked model",
          sub: snapshot.deviceCodename ? `codename: ${snapshot.deviceCodename}` : `source: ${snapshot.source}`,
        },
        {
          label: "OS & Firmware",
          value: `${snapshot.osName}${snapshot.osVersion ? ` ${snapshot.osVersion}` : ""}`,
          sub: snapshot.firmwareBuildId
            ? `${snapshot.firmwareBuildId}`
            : snapshot.androidSdk
            ? `SDK ${snapshot.androidSdk}`
            : snapshot.isStandalonePwa
            ? "Standalone PWA"
            : "Web runtime",
        },
        {
          label: "Silicon & Arch",
          value: snapshot.architecture,
          sub: snapshot.socOrHardware
            ? `SoC: ${snapshot.socOrHardware}`
            : snapshot.bitness
            ? `${snapshot.bitness}-bit`
            : "Run probe for SoC",
        },
        {
          label: "CPU & Memory",
          value: `${snapshot.cpuCores ?? "?"} cores · ${snapshot.ramGb ?? "?"} GB RAM`,
          sub: snapshot.gpuRenderer ? snapshot.gpuRenderer : "GPU info not exposed",
        },
        {
          label: "Power & Thermal",
          value:
            snapshot.batteryPercent !== null
              ? `${snapshot.batteryPercent}%${snapshot.batteryCharging ? " (charging)" : ""}`
              : "Battery API restricted",
          sub:
            snapshot.thermalC !== null
              ? `${snapshot.thermalC.toFixed(1)}°C live sensor`
              : "Run probe for thermal",
        },
        {
          label: "Kernel & Security",
          value: snapshot.kernelVersion || "Kernel via probe",
          sub: snapshot.securityPatch
            ? `Patch ${snapshot.securityPatch}`
            : snapshot.bootloaderLocked === false
            ? "Bootloader unlocked"
            : snapshot.bootloaderLocked === true
            ? "Bootloader locked"
            : snapshot.networkType
            ? `Link: ${snapshot.networkType}`
            : "Patch via probe",
        },
      ]
    : [];

  return (
    <div className="space-y-4 font-mono text-xs">
      {/* Header Controls */}
      <section className="bg-[#020502] border border-[#0d3815] rounded-lg p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <h3 className="text-sm font-bold text-[#ffffff] flex items-center gap-2">
              <ScanSearch className="w-4 h-4 text-[#00ff66] shrink-0" />
              <span>Hardware &amp; Firmware Auto-Detection</span>
            </h3>
            <p className="text-xs text-[#4ade80]/80 leading-relaxed">
              Automatically identifies CPU, RAM, GPU, OS, firmware build, and thermal limits to
              generate a device-tuned optimization profile.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={() => runDetection(true)}
              disabled={isDetecting}
              className="min-h-[44px] px-4 rounded-md bg-[#002b0e] hover:bg-[#003d14] border border-[#00ff66]/50 text-[#00ff66] font-bold text-xs flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${isDetecting ? "animate-spin" : ""}`} />
              <span>Auto-Detect</span>
            </button>
            <button
              type="button"
              onClick={handleBenchmark}
              disabled={isBenchmarking || !snapshot}
              className="min-h-[44px] px-4 rounded-md bg-[#040e06] hover:bg-[#001507] border border-[#0d3815] text-[#d1fae5] text-xs flex items-center gap-2 cursor-pointer"
            >
              <Gauge className={`w-4 h-4 text-[#00ff66] ${isBenchmarking ? "animate-spin" : ""}`} />
              <span>{isBenchmarking ? "Benchmarking..." : "Benchmark"}</span>
            </button>
          </div>
        </div>

        {/* Detected Spec Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {identityCards.map((card) => (
            <div
              key={card.label}
              className="bg-[#000000] border border-[#0d3815] rounded-md p-3 space-y-1 min-w-0"
            >
              <div className="text-[11px] text-[#4ade80]/70">{card.label}</div>
              <div className="text-xs font-bold text-[#ffffff] break-words">{card.value}</div>
              <div className="text-[11px] text-[#86efac]/85 truncate" title={card.sub}>
                {card.sub}
              </div>
            </div>
          ))}
        </div>

        {snapshot?.benchmark && (
          <div className="bg-[#000000] border border-[#00ff66]/40 rounded-md p-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#d1fae5]">
            <span className="flex items-center gap-1.5 font-bold text-[#00ff66]">
              <Cpu className="w-4 h-4" />
              <span>
                Benchmark Score: {snapshot.benchmark.score} ({snapshot.benchmark.tier})
              </span>
            </span>
            <span className="text-[#86efac] tabular-nums">
              CPU {snapshot.benchmark.computeOpsMs}ms · SHA-256 {snapshot.benchmark.sha256Ms}ms ·
              JSON {snapshot.benchmark.jsonRoundtripMs}ms
            </span>
          </div>
        )}
      </section>

      {/* Firmware Probe Import */}
      <section className="bg-[#020502] border border-[#0d3815] rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#0d3815] pb-2.5">
          <h4 className="text-xs font-bold text-[#ffffff]">
            Deep Firmware &amp; Kernel Probe (Termux / ADB / Shizuku)
          </h4>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleCopy(oneLiner, "probe_oneliner")}
              className="min-h-[36px] px-3 rounded bg-[#040e06] border border-[#0d3815] text-[#d1fae5] hover:text-[#00ff66] text-[11px] flex items-center gap-1.5 cursor-pointer"
            >
              {copiedId === "probe_oneliner" ? (
                <Check className="w-3.5 h-3.5 text-[#39ff14]" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#86efac]" />
              )}
              <span>{copiedId === "probe_oneliner" ? "Copied" : "Copy One-Liner"}</span>
            </button>
            <a
              href={probeScriptDownloadUrl}
              className="min-h-[36px] px-3 rounded bg-[#002b0e] border border-[#00ff66]/50 text-[#00ff66] text-[11px] font-bold flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Probe Script</span>
            </a>
          </div>
        </div>

        <textarea
          value={probeInput}
          onChange={(e) => setProbeInput(e.target.value)}
          rows={4}
          placeholder="Paste output from `getprop`, `uname -a`, `grep MemTotal /proc/meminfo`, or `termux-battery-status` to identify exact SoC, firmware build, security patch, and thermal ceiling..."
          className="w-full bg-[#000000] border border-[#0d3815] rounded-md p-3 text-xs text-[#d1fae5] placeholder-[#4ade80]/35 focus:outline-none focus:border-[#00ff66] select-text resize-y"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleImportProbe}
            className="min-h-[44px] px-4 rounded-md bg-[#00ff66] hover:bg-[#39ff14] text-[#000000] font-bold text-xs cursor-pointer"
          >
            Parse Probe &amp; Recalibrate
          </button>
          {probeNotice && <span className="text-[11px] text-[#86efac]">{probeNotice}</span>}
        </div>
      </section>

      {/* Calibration Profile & Export */}
      {calibration && (
        <section className="bg-[#020502] border border-[#0d3815] rounded-lg p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#0d3815] pb-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-bold text-[#ffffff]">
                <Sliders className="w-4 h-4 text-[#00ff66] shrink-0" />
                <span>{calibration.profileLabel}</span>
              </div>
              <p className="text-[11px] text-[#4ade80]/80 mt-0.5">{calibration.summary}</p>
            </div>
            <span className="text-[11px] text-[#86efac] shrink-0">{calibration.profileId}</span>
          </div>

          {calibration.warnings.length > 0 && (
            <div className="space-y-1.5">
              {calibration.warnings.map((w, i) => (
                <div
                  key={i}
                  className="p-2.5 rounded-md bg-[#261f00] border border-[#ffdd00]/40 text-[11px] text-[#fde68a] flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 text-[#ffdd00] shrink-0 mt-0.5" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#0d3815] text-[#86efac] text-[11px]">
                  <th className="py-2 pr-3 font-medium">Parameter</th>
                  <th className="py-2 pr-3 font-medium">Tuned Value</th>
                  <th className="py-2 font-medium">Rationale</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0d3815]/60">
                {calibration.optimizations.map((opt) => (
                  <tr key={opt.parameter} className="text-[#d1fae5]">
                    <td className="py-2.5 pr-3 whitespace-nowrap font-bold text-[#ffffff]">
                      {opt.parameter}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap text-[#00ff66] tabular-nums">
                      {opt.value}
                    </td>
                    <td className="py-2.5 text-[#4ade80]/85">{opt.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={handleSaveAndRegister}
              disabled={isRegistering}
              className="flex-1 min-w-[180px] min-h-[44px] px-4 rounded-md bg-[#00ff66] hover:bg-[#39ff14] disabled:opacity-60 text-[#000000] font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <Server className="w-4 h-4" />
              <span>{isRegistering ? "Syncing..." : "Save & Sync to Fleet"}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadCalibrationScript}
              className="min-h-[44px] px-4 rounded-md bg-[#002b0e] hover:bg-[#003d14] border border-[#00ff66]/50 text-[#00ff66] font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Download Tuned Script</span>
            </button>
            <button
              type="button"
              onClick={() => handleCopy(calibration.calibrationScript, "cal_script")}
              className="min-h-[44px] px-4 rounded-md bg-[#040e06] hover:bg-[#001507] border border-[#0d3815] text-[#d1fae5] text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              {copiedId === "cal_script" ? (
                <Check className="w-4 h-4 text-[#39ff14]" />
              ) : (
                <Copy className="w-4 h-4 text-[#86efac]" />
              )}
              <span>{copiedId === "cal_script" ? "Copied" : "Copy Script"}</span>
            </button>
          </div>

          {saveNotice && (
            <div className="flex items-center gap-2 text-[11px] text-[#39ff14]">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{saveNotice}</span>
            </div>
          )}

          <div className="max-h-60 overflow-auto rounded-md border border-[#0d3815] bg-[#000000] p-3">
            <pre className="text-[11px] text-[#d1fae5] leading-relaxed whitespace-pre select-text">
              {calibration.calibrationScript}
            </pre>
          </div>
        </section>
      )}
    </div>
  );
}
