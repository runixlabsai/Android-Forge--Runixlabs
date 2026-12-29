"use client";

import React, { createContext, useContext, useEffect, useState, useCallback, Component, type ReactNode } from "react";
import { onAuthStateChanged, signInWithPopup, signOut, type User } from "firebase/auth";
import { getFirebaseAuth, getGoogleProvider, testFirestoreConnection } from "@/lib/firebase";
import { ensureUserProfile } from "@/lib/cloud-sync";

export type CloudSyncState = "idle" | "syncing" | "live" | "error";

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  authError: string | null;
  connectionStatus: "unknown" | "ok" | "offline" | "denied";
  syncState: CloudSyncState;
  setSyncState: (state: CloudSyncState) => void;
  lastSyncedAt: string | null;
  setLastSyncedAt: (iso: string | null) => void;
  signInWithGoogle: () => Promise<User | null>;
  logOut: () => Promise<void>;
  clearAuthError: () => void;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class FirebaseErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || "Unexpected cloud sync error." };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#000000] text-[#d1fae5] flex items-center justify-center p-6 font-mono">
          <div className="max-w-md w-full border border-[#7f1d1d] bg-[#160505] rounded-lg p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#fca5a5] uppercase tracking-wider">
              Cloud Sync Recovery Boundary
            </h2>
            <p className="text-xs text-[#fecaca] break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: "" })}
              className="px-3 py-1.5 rounded border border-[#00ff66]/40 bg-[#002b0e] text-[#00ff66] text-xs cursor-pointer"
            >
              Retry Workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<"unknown" | "ok" | "offline" | "denied">("unknown");
  const [syncState, setSyncState] = useState<CloudSyncState>("idle");
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    const auth = getFirebaseAuth();

    const unsub = onAuthStateChanged(
      auth,
      (nextUser) => {
        if (!mounted) return;
        setUser(nextUser);
        setAuthReady(true);
        if (nextUser && nextUser.emailVerified) {
          void ensureUserProfile(nextUser).catch((err: unknown) => {
            if (!mounted) return;
            console.error("Profile sync deferred:", err);
          });
        }
      },
      (err) => {
        if (!mounted) return;
        setAuthError(err.message || "Authentication listener error.");
        setAuthReady(true);
      }
    );

    queueMicrotask(() => {
      void testFirestoreConnection().then((status) => {
        if (mounted) setConnectionStatus(status);
      });
    });

    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setAuthError(null);
    try {
      const auth = getFirebaseAuth();
      const provider = getGoogleProvider();
      const cred = await signInWithPopup(auth, provider);
      if (cred.user.emailVerified) {
        await ensureUserProfile(cred.user).catch((err: unknown) => {
          console.error("Profile initialization warning:", err);
        });
      }
      return cred.user;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Google Sign-In failed.";
      setAuthError(msg);
      return null;
    }
  }, []);

  const logOut = useCallback(async () => {
    setAuthError(null);
    try {
      await signOut(getFirebaseAuth());
      setSyncState("idle");
      setLastSyncedAt(null);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Sign-out failed.");
    }
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <FirebaseErrorBoundary>
      <FirebaseContext.Provider
        value={{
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
        }}
      >
        {children}
      </FirebaseContext.Provider>
    </FirebaseErrorBoundary>
  );
}

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error("useFirebase must be used inside <FirebaseProvider>.");
  }
  return ctx;
}
