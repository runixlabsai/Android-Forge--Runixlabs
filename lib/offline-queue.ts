"use client";

export interface QueuedDispatch {
  id: string;
  action: string;
  idempotencyKey: string;
  source: string;
  payload: Record<string, unknown>;
  callbackUrl?: string;
  createdAt: string;
  attempts: number;
  maxAttempts: number;
  nextRetryAt: number;
  lastError: string | null;
  status: "queued" | "dead_letter";
}

const DB_NAME = "runix-forge-offline";
const DB_VERSION = 2;
const STORE_NAME = "dispatch_queue";
const DEFAULT_MAX_ATTEMPTS = 5;

function normalizeItem(raw: Partial<QueuedDispatch>): QueuedDispatch {
  return {
    id: String(raw.id || `${raw.action || "dispatch"}:${Date.now().toString(36)}`),
    action: String(raw.action || "health_probe"),
    idempotencyKey: String(raw.idempotencyKey || ""),
    source: String(raw.source || "android_console"),
    payload: raw.payload && typeof raw.payload === "object" ? raw.payload : {},
    ...(raw.callbackUrl ? { callbackUrl: raw.callbackUrl } : {}),
    createdAt: raw.createdAt || new Date().toISOString(),
    attempts: typeof raw.attempts === "number" ? raw.attempts : 0,
    maxAttempts: typeof raw.maxAttempts === "number" ? raw.maxAttempts : DEFAULT_MAX_ATTEMPTS,
    nextRetryAt: typeof raw.nextRetryAt === "number" ? raw.nextRetryAt : 0,
    lastError: typeof raw.lastError === "string" ? raw.lastError : null,
    status: raw.status === "dead_letter" ? "dead_letter" : "queued",
  };
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Failed to open IndexedDB"));
  });
}

async function putItem(item: QueuedDispatch): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(item);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error("Failed to persist offline dispatch"));
    };
  });
}

export async function enqueueOfflineDispatch(
  item: Pick<QueuedDispatch, "action" | "idempotencyKey" | "source" | "payload" | "callbackUrl">
): Promise<QueuedDispatch> {
  const entry: QueuedDispatch = {
    ...item,
    id: `${item.action}:${item.idempotencyKey || Date.now().toString(36)}`,
    createdAt: new Date().toISOString(),
    attempts: 0,
    maxAttempts: DEFAULT_MAX_ATTEMPTS,
    nextRetryAt: 0,
    lastError: null,
    status: "queued",
  };
  await putItem(entry);
  return entry;
}

export async function listOfflineDispatches(): Promise<QueuedDispatch[]> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        db.close();
        const raw = (req.result as Partial<QueuedDispatch>[]) || [];
        resolve(raw.map(normalizeItem).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      };
      req.onerror = () => {
        db.close();
        reject(req.error || new Error("Failed to read offline queue"));
      };
    });
  } catch {
    return [];
  }
}

export async function removeOfflineDispatch(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error("Failed to remove offline dispatch"));
    };
  });
}

export async function retryDeadLetterItem(id: string): Promise<boolean> {
  const items = await listOfflineDispatches();
  const target = items.find((i) => i.id === id);
  if (!target) return false;
  await putItem({
    ...target,
    status: "queued",
    attempts: 0,
    nextRetryAt: 0,
    lastError: null,
  });
  return true;
}

export async function clearDeadLetterQueue(): Promise<number> {
  const items = await listOfflineDispatches();
  const dead = items.filter((i) => i.status === "dead_letter");
  for (const item of dead) {
    await removeOfflineDispatch(item.id);
  }
  return dead.length;
}

function computeBackoffMs(attempts: number): number {
  const base = Math.min(60_000, 1000 * Math.pow(2, attempts));
  const jitter = Math.floor(Math.random() * 500);
  return base + jitter;
}

export async function flushOfflineQueue(forceImmediate = false): Promise<{
  sent: number;
  failed: number;
  deadLettered: number;
  remaining: number;
}> {
  const items = await listOfflineDispatches();
  const now = Date.now();
  let sent = 0;
  let failed = 0;
  let deadLettered = 0;

  for (const item of items) {
    if (item.status === "dead_letter") continue;
    if (!forceImmediate && item.nextRetryAt > now) continue;

    try {
      const res = await fetch("/api/automation/dispatch", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Runix-Source": item.source,
          "x-runix-console": "1",
        },
        body: JSON.stringify({
          action: item.action,
          idempotencyKey: item.idempotencyKey,
          source: item.source,
          payload: item.payload,
          ...(item.callbackUrl ? { callbackUrl: item.callbackUrl } : {}),
        }),
      });
      if (res.ok || res.status === 422 || res.status === 400) {
        await removeOfflineDispatch(item.id);
        sent++;
      } else {
        const nextAttempts = item.attempts + 1;
        const promoted = nextAttempts >= item.maxAttempts;
        await putItem({
          ...item,
          attempts: nextAttempts,
          lastError: `HTTP ${res.status}`,
          status: promoted ? "dead_letter" : "queued",
          nextRetryAt: promoted ? 0 : now + computeBackoffMs(nextAttempts),
        });
        if (promoted) deadLettered++;
        else failed++;
      }
    } catch (err) {
      const nextAttempts = item.attempts + 1;
      const promoted = nextAttempts >= item.maxAttempts;
      await putItem({
        ...item,
        attempts: nextAttempts,
        lastError: err instanceof Error ? err.message : "Network error",
        status: promoted ? "dead_letter" : "queued",
        nextRetryAt: promoted ? 0 : now + computeBackoffMs(nextAttempts),
      });
      if (promoted) deadLettered++;
      else failed++;
    }
  }

  const remaining = (await listOfflineDispatches()).filter((i) => i.status === "queued").length;
  return { sent, failed, deadLettered, remaining };
}
