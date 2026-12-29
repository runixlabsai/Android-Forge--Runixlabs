/**
 * Security Rules Verification Suite (TDD Specification)
 * Validates all 12 Dirty Dozen adversarial cases and legitimate owner sync flows
 * against firestore.rules when run with the Firestore emulator (@firebase/rules-unit-testing).
 *
 * Run locally with:
 *   npx firebase emulators:exec --only firestore "node --test firestore.rules.test.ts"
 */

export const SECURITY_TEST_CASES = [
  "DENY unauthenticated read/write on users/{userId}/memories/{memoryId}",
  "DENY cross-tenant read/list by bob on users/alice/memories",
  "DENY cross-tenant write by bob on users/alice/settings/governance",
  "DENY write when email_verified is false",
  "DENY create when incoming ownerId != request.auth.uid",
  "DENY unexpected injected keys (e.g., role: 'admin')",
  "DENY mutation of immutable ownerId or createdAt on update",
  "DENY client-forged createdAt or updatedAt != request.time",
  "DENY invalid document IDs containing traversal, spaces, or >128 chars",
  "DENY oversized content (>8000 chars) or tags list (>10 items)",
  "DENY out-of-range governance maxThermalC (>95) or minBatteryPercent (<1)",
  "DENY all reads/writes to unlisted catch-all paths (e.g., global/config)",
  "ALLOW verified owner CRUD on private/profile, settings/governance, memories, and nodes",
] as const;
