"use client";

import React, { useState } from "react";
import { Download, WifiOff, X, Smartphone } from "lucide-react";
import { usePWAInstall, useOnlineStatus } from "@/hooks/use-pwa-install";

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        aria-label="Install Runix Forge app"
        className={`flex items-center justify-center gap-1.5 rounded border border-[#00ff66]/60 bg-[#002b0e] hover:bg-[#003d14] text-[#00ff66] font-mono text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          compact ? "min-h-[38px] px-2.5" : "min-h-[40px] px-3"
        }`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{compact ? "Install" : "Install App"}</span>
      </button>
    );
  }

  if (isIOS || isAndroid) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          aria-label="Install Runix Forge to home screen"
          className={`flex items-center justify-center gap-1.5 rounded border border-[#0d3815] bg-[#040e06] hover:bg-[#001507] text-[#86efac] font-mono text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            compact ? "min-h-[38px] px-2.5" : "min-h-[40px] px-3"
          }`}
        >
          <Smartphone className="w-3.5 h-3.5 text-[#00ff66] shrink-0" />
          <span>Add App</span>
        </button>

        {showGuide && (
          <div
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4"
            onClick={() => setShowGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-t-2xl sm:rounded-lg border border-[#0d3815] bg-[#020502] p-5 pb-safe text-[#d1fae5] font-mono space-y-3 animate-slideUp"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 rounded-full bg-[#0d3815] mx-auto sm:hidden" />
              <div className="flex items-center justify-between border-b border-[#0d3815] pb-2">
                <h3 className="text-sm font-bold text-[#ffffff]">
                  {isAndroid ? "Install on Android" : "Install on iPhone / iPad"}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#4ade80]/70 hover:text-[#ffffff] cursor-pointer -mr-2"
                  aria-label="Close install guide"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {isAndroid ? (
                <ol className="text-xs text-[#86efac] space-y-2 list-decimal list-inside leading-relaxed">
                  <li>Open the browser menu (three dots in the top right).</li>
                  <li>
                    Tap <span className="text-[#ffffff] font-bold">Add to Home screen</span> or{" "}
                    <span className="text-[#ffffff] font-bold">Install app</span>.
                  </li>
                  <li>
                    Launch Runix Forge standalone with home-screen shortcuts for Terminal,
                    Automation, Linter, and Telemetry.
                  </li>
                </ol>
              ) : (
                <ol className="text-xs text-[#86efac] space-y-2 list-decimal list-inside leading-relaxed">
                  <li>
                    Tap the <span className="text-[#ffffff] font-bold">Share</span> button in Safari.
                  </li>
                  <li>
                    Select <span className="text-[#ffffff] font-bold">Add to Home Screen</span>.
                  </li>
                </ol>
              )}
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full min-h-[44px] rounded bg-[#00ff66] text-[#000000] font-bold text-xs cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-10 left-3 right-3 sm:right-auto z-50 flex items-center gap-2 rounded border border-[#ffdd00]/50 bg-[#261f00] px-3 py-2 text-xs font-mono text-[#fde68a] shadow-lg"
    >
      <WifiOff className="w-4 h-4 text-[#ffdd00] shrink-0" />
      <span>Offline — local tools active; automation dispatches will queue.</span>
    </div>
  );
}

export function ServiceWorkerRegister() {
  React.useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    if (process.env.NODE_ENV !== "production") {
      navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => {
          for (const reg of registrations) {
            reg.unregister().catch(() => {});
          }
        })
        .catch(() => {});
      return;
    }

    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .catch(() => {
        /* ignore registration errors inside restricted preview sandboxes */
      });

    const onSwMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === "RUNIX_FLUSH_OFFLINE_QUEUE") {
        void import("@/lib/offline-queue").then(({ flushOfflineQueue }) => {
          void flushOfflineQueue().catch(() => {});
        });
      }
    };
    navigator.serviceWorker.addEventListener("message", onSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener("message", onSwMessage);
    };
  }, []);

  return null;
}
