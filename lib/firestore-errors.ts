export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | null;
    email: string | null;
    emailVerified: boolean;
    isAnonymous: boolean;
    tenantId: string | null;
    providerInfo: Array<{
      providerId: string;
      displayName: string | null;
      email: string | null;
    }>;
  };
}

export function formatFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null,
  currentUser: {
    uid: string;
    email: string | null;
    emailVerified: boolean;
    isAnonymous: boolean;
    tenantId: string | null;
    providerData: Array<{
      providerId: string;
      displayName: string | null;
      email: string | null;
    }>;
  } | null
): FirestoreErrorInfo {
  const message =
    error instanceof Error ? error.message : typeof error === "string" ? error : "Unknown Firestore error";
  return {
    error: message,
    operationType,
    path,
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? false,
      isAnonymous: currentUser?.isAnonymous ?? false,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo: (currentUser?.providerData ?? []).map((p) => ({
        providerId: p.providerId,
        displayName: p.displayName,
        email: p.email,
      })),
    },
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
  currentUser: {
    uid: string;
    email: string | null;
    emailVerified: boolean;
    isAnonymous: boolean;
    tenantId: string | null;
    providerData: Array<{
      providerId: string;
      displayName: string | null;
      email: string | null;
    }>;
  } | null
): Error {
  const info = formatFirestoreErrorInfo(error, operationType, path, currentUser);
  const serialized = JSON.stringify(info);
  console.error("Firestore Error:", serialized);
  return new Error(info.error);
}
