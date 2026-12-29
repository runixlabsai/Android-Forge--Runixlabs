import crypto from "node:crypto";
import type { PushSubscriptionRecord } from "@/lib/automation-store";

export interface VapidDeliveryResult {
  sent: number;
  failed: number;
  expiredEndpoints: string[];
  errors: string[];
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function decodeBase64Url(input: string): Buffer {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + "=".repeat(padLen), "base64");
}

function derToRawEcdsaSignature(der: Buffer): Buffer {
  // Expected DER sequence for P-256 signature: 0x30 len 0x02 rLen R 0x02 sLen S
  let offset = 2;
  if (der[0] !== 0x30) throw new Error("Invalid DER signature header.");
  if (der[1] & 0x80) offset += der[1] & 0x7f;
  if (der[offset] !== 0x02) throw new Error("Invalid DER integer tag for R.");
  const rLen = der[offset + 1];
  const r = der.subarray(offset + 2, offset + 2 + rLen);
  offset += 2 + rLen;
  if (der[offset] !== 0x02) throw new Error("Invalid DER integer tag for S.");
  const sLen = der[offset + 1];
  const s = der.subarray(offset + 2, offset + 2 + sLen);

  const out = Buffer.alloc(64);
  r.subarray(Math.max(0, r.length - 32)).copy(out, 32 - Math.min(32, r.length));
  s.subarray(Math.max(0, s.length - 32)).copy(out, 64 - Math.min(32, s.length));
  return out;
}

function createVapidJwt(endpoint: string, publicKeyB64: string, privateKeyB64: string, subject: string): string {
  const origin = new URL(endpoint).origin;
  const header = base64UrlEncode(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const payload = base64UrlEncode(JSON.stringify({ aud: origin, exp, sub: subject }));
  const signingInput = `${header}.${payload}`;

  const pubRaw = decodeBase64Url(publicKeyB64);
  const privRaw = decodeBase64Url(privateKeyB64);

  if (pubRaw.length !== 65 || pubRaw[0] !== 0x04 || privRaw.length !== 32) {
    throw new Error("VAPID keys must be raw base64url-encoded P-256 keys (65-byte pub, 32-byte priv).");
  }

  const jwk: crypto.JsonWebKey = {
    kty: "EC",
    crv: "P-256",
    x: base64UrlEncode(pubRaw.subarray(1, 33)),
    y: base64UrlEncode(pubRaw.subarray(33, 65)),
    d: base64UrlEncode(privRaw),
  };

  const privateKey = crypto.createPrivateKey({ key: jwk, format: "jwk" });
  const derSig = crypto.sign("sha256", Buffer.from(signingInput, "utf8"), privateKey);
  const rawSig = derToRawEcdsaSignature(derSig);
  return `${signingInput}.${base64UrlEncode(rawSig)}`;
}

export function isVapidConfigured(): boolean {
  return Boolean(process.env.VAPID_PUBLIC_KEY?.trim() && process.env.VAPID_PRIVATE_KEY?.trim());
}

/**
 * Sends standards-compliant RFC 8292 VAPID-signed wake-up ("tickle") Web Push
 * notifications with zero external dependencies. The service worker fetches the
 * latest alert details upon waking, avoiding risky hand-rolled AES-GCM code.
 */
export async function sendVapidTickleToSubscriptions(
  subscriptions: PushSubscriptionRecord[],
  urgency: "very-low" | "low" | "normal" | "high" = "high"
): Promise<VapidDeliveryResult> {
  const pubKey = process.env.VAPID_PUBLIC_KEY?.trim() || "";
  const privKey = process.env.VAPID_PRIVATE_KEY?.trim() || "";
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:admin@runix.local";

  if (!pubKey || !privKey) {
    return {
      sent: 0,
      failed: subscriptions.length,
      expiredEndpoints: [],
      errors: ["VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are not configured."],
    };
  }

  let sent = 0;
  let failed = 0;
  const expiredEndpoints: string[] = [];
  const errors: string[] = [];

  for (const sub of subscriptions.slice(0, 50)) {
    try {
      const jwt = createVapidJwt(sub.endpoint, pubKey, privKey, subject);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      const res = await fetch(sub.endpoint, {
        method: "POST",
        headers: {
          Authorization: `vapid t=${jwt}, k=${pubKey}`,
          TTL: "120",
          Urgency: urgency,
          "Content-Length": "0",
        },
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (res.status === 200 || res.status === 201 || res.status === 202) {
        sent++;
      } else if (res.status === 404 || res.status === 410) {
        failed++;
        expiredEndpoints.push(sub.endpoint);
      } else {
        failed++;
        errors.push(`Endpoint ${new URL(sub.endpoint).host} returned HTTP ${res.status}`);
      }
    } catch (err) {
      failed++;
      errors.push(err instanceof Error ? err.message : "Push delivery error");
    }
  }

  return { sent, failed, expiredEndpoints, errors };
}
