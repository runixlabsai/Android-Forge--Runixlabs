"use client";

import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
  type Unsubscribe,
} from "firebase/firestore";
import type { User } from "firebase/auth";
import { getFirebaseDb } from "./firebase";
import { handleFirestoreError, OperationType } from "./firestore-errors";
import type {
  AiGovernancePolicy,
  AiMemoryCategory,
  AiMemoryEntry,
  AiMemorySource,
} from "./ai-memory-types";
import type { FleetNodeView } from "./automation-types";

const MAX_SYNC_DOCS = 100;

const VALID_CATEGORIES = new Set<AiMemoryCategory>([
  "calibration",
  "troubleshooting",
  "governance",
  "incident",
  "preference",
  "hardware_baseline",
]);

const VALID_SOURCES = new Set<AiMemorySource>([
  "manual",
  "ai_governance",
  "ai_calibration",
  "ai_troubleshooting",
  "guidance_bot",
  "mcp",
  "system",
]);

const VALID_PLATFORMS = new Set<FleetNodeView["platform"]>([
  "termux_arm64",
  "android_adb",
  "ubuntu_x86_64",
  "other",
]);

export function sanitizeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, "_").replace(/_+/g, "_").slice(0, 128);
  return cleaned.length > 0 ? cleaned : "item_0";
}

function clampStr(val: string | null | undefined, maxLen: number): string {
  return (val ?? "").slice(0, maxLen);
}

function clampNum(val: number | null | undefined, min: number, max: number): number | null {
  if (typeof val !== "number" || !Number.isFinite(val)) return null;
  return Math.min(max, Math.max(min, val));
}

function timestampToIso(val: unknown): string {
  if (val && typeof val === "object" && "toDate" in val && typeof (val as Timestamp).toDate === "function") {
    return (val as Timestamp).toDate().toISOString();
  }
  if (typeof val === "string" && val.length > 0) return val;
  return new Date().toISOString();
}

export interface CloudSyncSnapshot {
  governance: AiGovernancePolicy | null;
  memories: AiMemoryEntry[];
  nodes: FleetNodeView[];
  syncedAt: string;
}

export async function ensureUserProfile(user: User): Promise<void> {
  if (!user.emailVerified) return;
  const db = getFirebaseDb();
  const path = `users/${user.uid}/private/profile`;
  const ref = doc(db, "users", user.uid, "private", "profile");
  try {
    const existing = await getDoc(ref);
    const email = clampStr(user.email || "unknown@local", 254);
    const displayName = clampStr(user.displayName || "", 120);
    if (existing.exists()) {
      await updateDoc(ref, {
        email,
        displayName,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: user.uid,
        email,
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    throw handleFirestoreError(err, OperationType.WRITE, path, user);
  }
}

export async function pushGovernanceToCloud(
  user: User,
  policy: AiGovernancePolicy
): Promise<void> {
  const db = getFirebaseDb();
  const path = `users/${user.uid}/settings/governance`;
  const ref = doc(db, "users", user.uid, "settings", "governance");
  const payload = {
    maxThermalC: clampNum(policy.maxThermalC, 20, 95) ?? 44,
    minBatteryPercent: clampNum(policy.minBatteryPercent, 1, 90) ?? 15,
    enforceIdempotency: Boolean(policy.enforceIdempotency),
    requireApprovalForMutating: Boolean(policy.requireApprovalForMutating),
    allowAutonomousJobEnqueue: Boolean(policy.allowAutonomousJobEnqueue),
    memoryAutoCapture: Boolean(policy.memoryAutoCapture),
    maxContextMemories: Math.round(clampNum(policy.maxContextMemories, 1, 20) ?? 6),
    updatedAt: serverTimestamp(),
  };
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ownerId: user.uid,
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    throw handleFirestoreError(err, OperationType.WRITE, path, user);
  }
}

export async function pushMemoriesToCloud(
  user: User,
  memories: AiMemoryEntry[]
): Promise<number> {
  const db = getFirebaseDb();
  const basePath = `users/${user.uid}/memories`;
  const limited = memories.slice(0, MAX_SYNC_DOCS);
  if (limited.length === 0) return 0;

  try {
    // Load existing IDs once so updates preserve immutable createdAt and obey affectedKeys allowlist.
    const existingSnap = await getDocs(
      query(collection(db, "users", user.uid, "memories"), where("ownerId", "==", user.uid), limit(MAX_SYNC_DOCS))
    );
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));

    const batch = writeBatch(db);
    for (const mem of limited) {
      const id = sanitizeDocId(mem.id);
      const ref = doc(db, "users", user.uid, "memories", id);
      const category = VALID_CATEGORIES.has(mem.category) ? mem.category : "preference";
      const source = VALID_SOURCES.has(mem.source) ? mem.source : "manual";
      const title = clampStr(mem.title.trim() || "Untitled Memory", 200);
      const content = clampStr(mem.content.trim() || "—", 8000);
      const tags = (Array.isArray(mem.tags) ? mem.tags : [])
        .map((t) => clampStr(String(t).trim(), 40))
        .filter((t) => t.length > 0)
        .slice(0, 10);
      const nodeId = mem.nodeId ? clampStr(mem.nodeId, 128) : null;
      const confidence = clampNum(mem.confidence, 0, 1);
      const expiresAt = mem.expiresAt ? clampStr(mem.expiresAt, 40) : null;

      if (existingIds.has(id)) {
        batch.update(ref, {
          category,
          title,
          content,
          tags,
          nodeId,
          pinned: Boolean(mem.pinned),
          confidence,
          source,
          expiresAt,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(ref, {
          ownerId: user.uid,
          category,
          title,
          content,
          tags,
          nodeId,
          pinned: Boolean(mem.pinned),
          confidence,
          source,
          expiresAt,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
    return limited.length;
  } catch (err) {
    throw handleFirestoreError(err, OperationType.WRITE, basePath, user);
  }
}

export async function pushNodesToCloud(
  user: User,
  nodes: FleetNodeView[]
): Promise<number> {
  const db = getFirebaseDb();
  const basePath = `users/${user.uid}/nodes`;
  const limited = nodes.slice(0, MAX_SYNC_DOCS);
  if (limited.length === 0) return 0;

  try {
    const existingSnap = await getDocs(
      query(collection(db, "users", user.uid, "nodes"), where("ownerId", "==", user.uid), limit(MAX_SYNC_DOCS))
    );
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));

    const batch = writeBatch(db);
    for (const node of limited) {
      const id = sanitizeDocId(node.id);
      const ref = doc(db, "users", user.uid, "nodes", id);
      const platform = VALID_PLATFORMS.has(node.platform) ? node.platform : "other";
      const fields = {
        name: clampStr(node.name.trim() || id, 128),
        platform,
        arch: clampStr(node.arch.trim() || "unknown", 64),
        batteryPercent: clampNum(node.batteryPercent, 0, 100),
        thermalC: clampNum(node.thermalC, -10, 150),
        wakeLock: typeof node.wakeLock === "boolean" ? node.wakeLock : null,
        tailscaleIp: node.tailscaleIp ? clampStr(node.tailscaleIp, 64) : null,
        tailscaleHostname: node.tailscaleHostname ? clampStr(node.tailscaleHostname, 128) : null,
        tailnetOnline: typeof node.tailnetOnline === "boolean" ? node.tailnetOnline : null,
        lastSource: clampStr(node.lastSource || "cloud_sync", 64),
        lastSeen: clampStr(node.lastSeen || new Date().toISOString(), 40),
        updatedAt: serverTimestamp(),
      };
      if (existingIds.has(id)) {
        batch.update(ref, fields);
      } else {
        batch.set(ref, {
          ownerId: user.uid,
          ...fields,
          createdAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
    return limited.length;
  } catch (err) {
    throw handleFirestoreError(err, OperationType.WRITE, basePath, user);
  }
}

function mapGovernanceDoc(data: Record<string, unknown>): AiGovernancePolicy {
  return {
    maxThermalC: typeof data.maxThermalC === "number" ? data.maxThermalC : 44,
    minBatteryPercent: typeof data.minBatteryPercent === "number" ? data.minBatteryPercent : 15,
    enforceIdempotency: Boolean(data.enforceIdempotency),
    requireApprovalForMutating: Boolean(data.requireApprovalForMutating),
    allowAutonomousJobEnqueue: Boolean(data.allowAutonomousJobEnqueue),
    memoryAutoCapture: Boolean(data.memoryAutoCapture),
    maxContextMemories: typeof data.maxContextMemories === "number" ? data.maxContextMemories : 6,
    updatedAt: timestampToIso(data.updatedAt),
  };
}

function mapMemoryDoc(id: string, data: Record<string, unknown>): AiMemoryEntry {
  const category = VALID_CATEGORIES.has(data.category as AiMemoryCategory)
    ? (data.category as AiMemoryCategory)
    : "preference";
  const source = VALID_SOURCES.has(data.source as AiMemorySource)
    ? (data.source as AiMemorySource)
    : "manual";
  return {
    id,
    category,
    title: typeof data.title === "string" ? data.title : "Untitled Memory",
    content: typeof data.content === "string" ? data.content : "",
    tags: Array.isArray(data.tags) ? data.tags.map((t) => String(t)) : [],
    nodeId: typeof data.nodeId === "string" ? data.nodeId : null,
    pinned: Boolean(data.pinned),
    confidence: typeof data.confidence === "number" ? data.confidence : null,
    source,
    expiresAt: typeof data.expiresAt === "string" ? data.expiresAt : null,
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

function mapNodeDoc(id: string, data: Record<string, unknown>): FleetNodeView {
  const platform = VALID_PLATFORMS.has(data.platform as FleetNodeView["platform"])
    ? (data.platform as FleetNodeView["platform"])
    : "other";
  return {
    id,
    name: typeof data.name === "string" ? data.name : id,
    platform,
    arch: typeof data.arch === "string" ? data.arch : "unknown",
    batteryPercent: typeof data.batteryPercent === "number" ? data.batteryPercent : null,
    thermalC: typeof data.thermalC === "number" ? data.thermalC : null,
    wakeLock: typeof data.wakeLock === "boolean" ? data.wakeLock : null,
    wireguardHandshakeSec: null,
    tailscaleIp: typeof data.tailscaleIp === "string" ? data.tailscaleIp : null,
    tailscaleHostname: typeof data.tailscaleHostname === "string" ? data.tailscaleHostname : null,
    tailnetOnline: typeof data.tailnetOnline === "boolean" ? data.tailnetOnline : null,
    lastSource: typeof data.lastSource === "string" ? data.lastSource : "cloud_sync",
    lastSeen: typeof data.lastSeen === "string" ? data.lastSeen : new Date().toISOString(),
  };
}

export async function pullCloudSnapshot(user: User): Promise<CloudSyncSnapshot> {
  const db = getFirebaseDb();
  const basePath = `users/${user.uid}`;
  try {
    const [govSnap, memSnap, nodeSnap] = await Promise.all([
      getDoc(doc(db, "users", user.uid, "settings", "governance")),
      getDocs(
        query(collection(db, "users", user.uid, "memories"), where("ownerId", "==", user.uid), limit(MAX_SYNC_DOCS))
      ),
      getDocs(
        query(collection(db, "users", user.uid, "nodes"), where("ownerId", "==", user.uid), limit(MAX_SYNC_DOCS))
      ),
    ]);
    return {
      governance: govSnap.exists() ? mapGovernanceDoc(govSnap.data() as Record<string, unknown>) : null,
      memories: memSnap.docs.map((d) => mapMemoryDoc(d.id, d.data() as Record<string, unknown>)),
      nodes: nodeSnap.docs.map((d) => mapNodeDoc(d.id, d.data() as Record<string, unknown>)),
      syncedAt: new Date().toISOString(),
    };
  } catch (err) {
    throw handleFirestoreError(err, OperationType.LIST, basePath, user);
  }
}

export function subscribeCloudSync(
  user: User,
  onUpdate: (partial: Partial<CloudSyncSnapshot>) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const db = getFirebaseDb();
  const unsubs: Unsubscribe[] = [];

  const govPath = `users/${user.uid}/settings/governance`;
  unsubs.push(
    onSnapshot(
      doc(db, "users", user.uid, "settings", "governance"),
      (snap) => {
        onUpdate({
          governance: snap.exists() ? mapGovernanceDoc(snap.data() as Record<string, unknown>) : null,
          syncedAt: new Date().toISOString(),
        });
      },
      (err) => onError(handleFirestoreError(err, OperationType.GET, govPath, user))
    )
  );

  const memPath = `users/${user.uid}/memories`;
  unsubs.push(
    onSnapshot(
      query(collection(db, "users", user.uid, "memories"), where("ownerId", "==", user.uid), limit(MAX_SYNC_DOCS)),
      (snap) => {
        onUpdate({
          memories: snap.docs.map((d) => mapMemoryDoc(d.id, d.data() as Record<string, unknown>)),
          syncedAt: new Date().toISOString(),
        });
      },
      (err) => onError(handleFirestoreError(err, OperationType.LIST, memPath, user))
    )
  );

  const nodePath = `users/${user.uid}/nodes`;
  unsubs.push(
    onSnapshot(
      query(collection(db, "users", user.uid, "nodes"), where("ownerId", "==", user.uid), limit(MAX_SYNC_DOCS)),
      (snap) => {
        onUpdate({
          nodes: snap.docs.map((d) => mapNodeDoc(d.id, d.data() as Record<string, unknown>)),
          syncedAt: new Date().toISOString(),
        });
      },
      (err) => onError(handleFirestoreError(err, OperationType.LIST, nodePath, user))
    )
  );

  return () => {
    for (const u of unsubs) u();
  };
}

export async function pushLocalStateToCloud(user: User): Promise<{
  memoriesCount: number;
  nodesCount: number;
  governanceSynced: boolean;
}> {
  if (!user.emailVerified) {
    throw new Error("Please verify your Google account email before syncing to cloud.");
  }
  await ensureUserProfile(user);
  const [memRes, govRes, nodesRes] = await Promise.all([
    fetch("/api/ai/memory?limit=100", { cache: "no-store" }),
    fetch("/api/ai/governance", { cache: "no-store" }),
    fetch("/api/automation/nodes", { cache: "no-store" }),
  ]);

  let memoriesCount = 0;
  let nodesCount = 0;
  let governanceSynced = false;

  if (memRes.ok) {
    const data = (await memRes.json()) as { memories?: AiMemoryEntry[] };
    memoriesCount = await pushMemoriesToCloud(user, data.memories ?? []);
  }
  if (govRes.ok) {
    const data = (await govRes.json()) as { policy?: AiGovernancePolicy };
    if (data.policy) {
      await pushGovernanceToCloud(user, data.policy);
      governanceSynced = true;
    }
  }
  if (nodesRes.ok) {
    const data = (await nodesRes.json()) as { nodes?: FleetNodeView[] };
    nodesCount = await pushNodesToCloud(user, data.nodes ?? []);
  }
  return { memoriesCount, nodesCount, governanceSynced };
}

export async function applyCloudSnapshotToLocal(snapshot: CloudSyncSnapshot): Promise<{
  memoriesApplied: number;
  nodesApplied: number;
  governanceApplied: boolean;
}> {
  let memoriesApplied = 0;
  let nodesApplied = 0;
  let governanceApplied = false;

  if (snapshot.governance) {
    const res = await fetch("/api/ai/governance", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(snapshot.governance),
    });
    if (res.ok) governanceApplied = true;
  }

  for (const mem of snapshot.memories) {
    const res = await fetch("/api/ai/memory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: mem.category,
        title: mem.title,
        content: mem.content,
        tags: mem.tags,
        nodeId: mem.nodeId,
        pinned: mem.pinned,
        confidence: mem.confidence,
        source: mem.source,
        expiresAt: mem.expiresAt ?? null,
      }),
    });
    if (res.ok) memoriesApplied += 1;
  }

  for (const node of snapshot.nodes) {
    const res = await fetch("/api/automation/nodes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: node.id,
        name: node.name,
        platform: node.platform,
        arch: node.arch,
        batteryPercent: node.batteryPercent,
        thermalC: node.thermalC,
        wakeLock: node.wakeLock,
        tailscaleIp: node.tailscaleIp,
        tailscaleHostname: node.tailscaleHostname,
        tailnetOnline: node.tailnetOnline,
        source: "cloud_sync",
      }),
    });
    if (res.ok) nodesApplied += 1;
  }

  return { memoriesApplied, nodesApplied, governanceApplied };
}
