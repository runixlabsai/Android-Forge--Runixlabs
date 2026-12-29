# Runix Forge — Firestore Security Specification

## Phase 0: Data Invariants & Access Control Model

All multi-device cloud sync data is strictly owner-isolated beneath `/users/{userId}/...`. There are no public collections, no shared write collections, and no client-granted admin roles.

### Collections & Ownership
1. `users/{userId}/private/profile`
   - Read/Write: Only `request.auth.uid == userId`.
   - Writes require `request.auth.token.email_verified == true`.
   - Immutable: `ownerId`, `createdAt`.
   - Server-time enforced: `createdAt == request.time` (create), `updatedAt == request.time` (create/update).
   - Bounded fields: `email` (1..254), `displayName` (0..120).

2. `users/{userId}/settings/governance`
   - Read/Write: Only `request.auth.uid == userId`.
   - Writes require `request.auth.token.email_verified == true`.
   - Numeric bounds: `maxThermalC` ∈ [20, 95], `minBatteryPercent` ∈ [1, 90], `maxContextMemories` ∈ [1, 20].
   - Exact key allowlist (`hasAll` + `hasOnly`), immutable `ownerId` and `createdAt`, `updatedAt == request.time`.

3. `users/{userId}/memories/{memoryId}`
   - Read (`get` / `list`) & Write: Only `request.auth.uid == userId` AND `resource.data.ownerId == request.auth.uid` on `list`.
   - Document ID regex: `^[a-zA-Z0-9_-]{1,128}$` on `get`/`create`/`update`/`delete`.
   - Enum guards: `category` ∈ 6 allowed values; `source` ∈ 7 allowed values.
   - Bounds: `title` (1..200), `content` (1..8000), `tags` (list ≤ 10, string elem ≤ 40), `nodeId` (null or string ≤ 128), `confidence` (null or number 0..1), `expiresAt` (null or string ≤ 40).

4. `users/{userId}/nodes/{nodeId}`
   - Read (`get` / `list`) & Write: Only `request.auth.uid == userId` AND `resource.data.ownerId == request.auth.uid` on `list`.
   - Document ID regex: `^[a-zA-Z0-9_-]{1,128}$`.
   - Enum guard: `platform` ∈ `{termux_arm64, android_adb, ubuntu_x86_64, other}`.
   - Bounds: `name` (1..128), `arch` (1..64), `batteryPercent` (null or 0..100), `thermalC` (null or -10..150), `tailscaleIp` (null or ≤ 64), `tailscaleHostname` (null or ≤ 128), `lastSource` (≤ 64), `lastSeen` (≤ 40).

## Dirty Dozen Test Matrix (12 Adversarial Payloads)

1. **Unauthenticated read/write** to `users/alice/memories/m1` → DENY.
2. **Cross-tenant read/list** by `bob` on `users/alice/memories` → DENY.
3. **Cross-tenant write** by `bob` on `users/alice/settings/governance` → DENY.
4. **Unverified email write** (`email_verified: false`) to own `users/alice/memories/m1` → DENY.
5. **Owner spoofing** by `alice` setting `ownerId: "bob"` on create → DENY.
6. **Privilege/field injection** adding unexpected key `role: "admin"` or `isPro: true` → DENY.
7. **Immutable field mutation** updating `ownerId` or `createdAt` on existing memory → DENY.
8. **Client timestamp forgery** passing static ISO string or past timestamp for `updatedAt` instead of `request.time` → DENY.
9. **Invalid document ID** (`"../evil"`, `"bad space"`, or `> 128` chars) → DENY.
10. **Oversized string / list DoS** (`content.size() == 9000` or `tags.size() == 25`) → DENY.
11. **Out-of-range numeric governance** (`maxThermalC: 999` or `minBatteryPercent: -5`) → DENY.
12. **Unlisted / catch-all path** (`test/connection`, `global/config`) → DENY.
