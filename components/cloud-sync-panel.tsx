"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  Cloud,
  CloudOff,
  LogIn,
  LogOut,
  RefreshCw,
  Upload,
  Download,
  ShieldCheck,
  AlertTriangle,
  X,
  Check,
  Radio,
} from "lucide-react";
import { useFirebase } from "./firebase-provider";
import {
  applyCloudSnapshotToLocal,
  pullCloudSnapshot,
  pushLocalStateToCloud,
  subscribeCloudSync,
  type CloudSyncSnapshot,
} from "@/lib/cloud-sync";
import { getFirebaseProjectMeta } from "@/lib/firebase";

function formatUtc(iso: string | null): string {
  if (!iso) return "Never";
  return `${iso.replace("T", " ").slice(0, 19)} UTC`;
}

export function CloudSyncHeaderButton({ onClick }: { onClick: () => void }) {
  const { user, syncState, connectionStatus } = useFirebase();
  const isLive = syncState === "live" && Boolean(user);
  const isSyncing = syncState === "syncing";
  const isOffline = connectionStatus === "offline";

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Open Multi-Device Cloud Sync"
      className={`min-h-[38px] min-w-[38px] md:min-h-[34px] md:min-w-0 px-2 md:px-2.5 py-1 rounded border text-xs font-mono flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
        isLive
          ? "bg-[#002b0e] text-[#39ff14] border-[#00ff66]/50"
          : user
          ? "bg-[#041409] text-[#86efac] border-[#0d3815] hover:border-[#00ff66]/40"
          : "bg-[#040e06] text-[#86efac]/80 hover:text-[#ffffff] border-[#0d3815]"
      }`}
    >
      {isSyncing ? (
        <RefreshCw className="w-3.5 h-3.5 text-[#00ff66] animate-spin" />
      ) : isOffline ? (
        <CloudOff className="w-3.5 h-3.5 text-[#fde047]" />
      ) : (
        <Cloud className={`w-3.5 h-3.5 ${isLive ? "text-[#39ff14]" : "text-[#00ff66]"}`} />
      )}
      <span className="hidden lg:inline">
        {isLive ? "Sync Live" : user ? "Cloud Sync" : "Sign In"}
      </span>
    </button>
  );
}

export function CloudSyncModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const {
    user,
    authReady,
    authError,
    connectionStatus,
    syncState,
    setSyncState,
    lastSyncedAt,
    setLastSyncedAt,
    signInWithGoogle,
    logOut,
    clearAuthError,
  } = useFirebase();

  const [liveSyncEnabled, setLiveSyncEnabled] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [opError, setOpError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [snapshot, setSnapshot] = useState<CloudSyncSnapshot | null>(null);
  const meta = getFirebaseProjectMeta();

  useEffect(() => {
    if (!authReady || !user || !liveSyncEnabled) {
      return;
    }
    const unsub = subscribeCloudSync(
      user,
      (partial) => {
        setSnapshot((prev) => ({
          governance: partial.governance !== undefined ? partial.governance : prev?.governance ?? null,
          memories: partial.memories !== undefined ? partial.memories : prev?.memories ?? [],
          nodes: partial.nodes !== undefined ? partial.nodes : prev?.nodes ?? [],
          syncedAt: partial.syncedAt ?? new Date().toISOString(),
        }));
        if (partial.syncedAt) setLastSyncedAt(partial.syncedAt);
      },
      (err) => {
        setSyncState("error");
        setOpError(err.message);
      }
    );
    return () => {
      unsub();
    };
  }, [authReady, user, liveSyncEnabled, setSyncState, setLastSyncedAt]);

  const handleToggleLiveSync = () => {
    setOpError(null);
    setStatusMessage(null);
    const next = !liveSyncEnabled;
    setLiveSyncEnabled(next);
    setSyncState(next ? "live" : "idle");
    if (!next) {
      setStatusMessage("Live sync listener paused.");
    } else {
      setStatusMessage("Live cloud listener active (read-only mirror; push/apply manually to avoid loops).");
    }
  };

  const handlePush = useCallback(async () => {
    if (!user) return;
    setIsBusy(true);
    setOpError(null);
    setStatusMessage(null);
    setSyncState("syncing");
    try {
      const res = await pushLocalStateToCloud(user);
      const ts = new Date().toISOString();
      setLastSyncedAt(ts);
      setSyncState(liveSyncEnabled ? "live" : "idle");
      setStatusMessage(
        `Pushed ${res.memoriesCount} memories, ${res.nodesCount} nodes${
          res.governanceSynced ? ", and governance policy" : ""
        } to cloud.`
      );
    } catch (err) {
      setSyncState("error");
      setOpError(err instanceof Error ? err.message : "Failed to push local state.");
    } finally {
      setIsBusy(false);
    }
  }, [user, liveSyncEnabled, setLastSyncedAt, setSyncState]);

  const handlePull = useCallback(async () => {
    if (!user) return;
    setIsBusy(true);
    setOpError(null);
    setStatusMessage(null);
    setSyncState("syncing");
    try {
      const pulled = await pullCloudSnapshot(user);
      setSnapshot(pulled);
      const applied = await applyCloudSnapshotToLocal(pulled);
      setLastSyncedAt(pulled.syncedAt);
      setSyncState(liveSyncEnabled ? "live" : "idle");
      setStatusMessage(
        `Pulled & applied ${applied.memoriesApplied} memories, ${applied.nodesApplied} nodes${
          applied.governanceApplied ? ", and governance policy" : ""
        } to this device.`
      );
    } catch (err) {
      setSyncState("error");
      setOpError(err instanceof Error ? err.message : "Failed to pull cloud state.");
    } finally {
      setIsBusy(false);
    }
  }, [user, liveSyncEnabled, setLastSyncedAt, setSyncState]);

  const handleApplyLiveSnapshot = useCallback(async () => {
    if (!snapshot) return;
    setIsBusy(true);
    setOpError(null);
    setStatusMessage(null);
    try {
      const applied = await applyCloudSnapshotToLocal(snapshot);
      setStatusMessage(
        `Applied live snapshot: ${applied.memoriesApplied} memories, ${applied.nodesApplied} nodes${
          applied.governanceApplied ? ", governance policy" : ""
        }.`
      );
    } catch (err) {
      setOpError(err instanceof Error ? err.message : "Failed to apply snapshot.");
    } finally {
      setIsBusy(false);
    }
  }, [snapshot]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Multi-Device Cloud Sync"
    >
      <div className="w-full max-w-lg rounded-lg border border-[#0d3815] bg-[#020703] text-[#d1fae5] font-mono shadow-2xl shadow-black/80 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#0d3815] bg-[#041007]">
          <div className="flex items-center gap-2">
            <Cloud className="w-4 h-4 text-[#00ff66]" />
            <h2 className="text-sm font-bold text-[#ecfdf5] tracking-wide">
              Multi-Device Cloud Sync
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cloud sync modal"
            className="p-1 rounded hover:bg-[#0d3815]/60 text-[#86efac] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-4 text-xs">
          {/* Status line */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded border border-[#0d3815] bg-[#030b05]">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-[#00ff66]" />
              <span className="text-[#86efac]">
                Owner-isolated vault ({meta.projectId})
              </span>
            </div>
            <span className="text-[11px] text-[#4ade80]/80">
              {connectionStatus === "offline"
                ? "Offline"
                : syncState === "live"
                ? "Live"
                : syncState === "syncing"
                ? "Syncing..."
                : "Ready"}
            </span>
          </div>

          {/* Auth Error */}
          {(authError || opError) && (
            <div className="flex items-start gap-2 p-2.5 rounded border border-[#7f1d1d] bg-[#240707] text-[#fca5a5]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="flex-1 break-words">{authError || opError}</div>
              {authError && (
                <button
                  type="button"
                  onClick={clearAuthError}
                  className="text-[11px] underline cursor-pointer shrink-0"
                >
                  Dismiss
                </button>
              )}
            </div>
          )}

          {/* Success notice */}
          {statusMessage && (
            <div className="flex items-start gap-2 p-2.5 rounded border border-[#00ff66]/40 bg-[#002b0e]/60 text-[#86efac]">
              <Check className="w-4 h-4 text-[#39ff14] shrink-0 mt-0.5" />
              <span>{statusMessage}</span>
            </div>
          )}

          {!authReady ? (
            <div className="flex items-center gap-2 py-6 justify-center text-[#86efac]">
              <RefreshCw className="w-4 h-4 animate-spin text-[#00ff66]" />
              <span>Checking sign-in state...</span>
            </div>
          ) : !user ? (
            <div className="space-y-3 py-2">
              <p className="text-[#86efac]/90 leading-relaxed">
                Sign in with Google to sync your AI Memory Vault, Governance Policy, and Fleet Node
                metadata securely across your desktop, tablet, and Android devices. Local mode stays
                available even when signed out.
              </p>
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="w-full py-2.5 px-4 rounded border border-[#00ff66]/60 bg-[#002b0e] hover:bg-[#003b14] text-[#39ff14] font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign in with Google</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Account card */}
              <div className="flex items-center justify-between gap-3 p-3 rounded border border-[#0d3815] bg-[#041007]">
                <div className="min-w-0">
                  <div className="text-[#ecfdf5] font-bold truncate">
                    {user.displayName || "Runix Operator"}
                  </div>
                  <div className="text-[11px] text-[#86efac] truncate">{user.email}</div>
                  <div className="text-[10px] text-[#4ade80]/70 mt-0.5">
                    {user.emailVerified ? "Verified account" : "Email verification required for writes"} • Last sync: {formatUtc(lastSyncedAt)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setLiveSyncEnabled(false);
                    setSnapshot(null);
                    void logOut();
                  }}
                  className="px-2.5 py-1.5 rounded border border-[#0d3815] bg-[#020502] hover:border-[#7f1d1d] hover:text-[#fca5a5] text-[#86efac] flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>

              {/* Manual Push / Pull */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={isBusy || !user.emailVerified}
                  onClick={() => void handlePush()}
                  className="py-2.5 px-3 rounded border border-[#00ff66]/50 bg-[#002b0e] hover:bg-[#003b14] disabled:opacity-50 text-[#39ff14] font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Push Local → Cloud</span>
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handlePull()}
                  className="py-2.5 px-3 rounded border border-[#38bdf8]/50 bg-[#041926] hover:bg-[#062436] disabled:opacity-50 text-[#7dd3fc] font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Pull Cloud → Local</span>
                </button>
              </div>

              {/* Live Sync Toggle */}
              <div className="p-3 rounded border border-[#0d3815] bg-[#030b05] space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Radio
                      className={`w-3.5 h-3.5 ${
                        liveSyncEnabled ? "text-[#39ff14] animate-pulse" : "text-[#4ade80]/60"
                      }`}
                    />
                    <div>
                      <div className="text-[#ecfdf5] font-semibold">Live Cloud Listener</div>
                      <div className="text-[11px] text-[#86efac]/75">
                        Streams updates from other devices in real time (max 100 docs/collection).
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleLiveSync}
                    className={`px-3 py-1 rounded border text-[11px] font-bold cursor-pointer shrink-0 ${
                      liveSyncEnabled
                        ? "border-[#00ff66]/60 bg-[#002b0e] text-[#39ff14]"
                        : "border-[#0d3815] bg-[#020502] text-[#86efac]"
                    }`}
                  >
                    {liveSyncEnabled ? "Active" : "Enable"}
                  </button>
                </div>

                {snapshot && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#0d3815]/80 text-[11px] text-[#86efac]">
                    <span>
                      Cloud snapshot: {snapshot.memories.length} memories • {snapshot.nodes.length} nodes •{" "}
                      {snapshot.governance ? "Policy present" : "No policy yet"}
                    </span>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleApplyLiveSnapshot()}
                      className="px-2 py-0.5 rounded border border-[#00ff66]/40 text-[#00ff66] hover:bg-[#002b0e] cursor-pointer disabled:opacity-50"
                    >
                      Apply to Device
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
