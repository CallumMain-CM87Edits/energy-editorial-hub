import { EditorialSessionUser, SharedAuthGroup } from "@/types/editorial";

export const SESSION_COOKIE_NAME = "ev_booking_session";

const VALID_ROLES = new Set<SharedAuthGroup>([
  "EDITORIAL",
  "EVENTS",
  "ADMIN",
  "AV_STAFF",
]);

function base64UrlToBytes(input: string): Uint8Array {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad =
    normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  const binary = atob(normalized + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function hmacSign(payloadB64: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(payloadB64)
  );
  const bytes = new Uint8Array(signature);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function verifySharedSessionCookie(
  cookieValue: string | undefined,
  secret: string | undefined
): Promise<EditorialSessionUser | null> {
  if (!cookieValue || !secret) return null;
  const parts = cookieValue.split(".");
  if (parts.length !== 2) return null;

  const [payloadB64, sigB64] = parts;
  const expectedSig = await hmacSign(payloadB64, secret);
  if (sigB64 !== expectedSig) return null;

  try {
    const jsonText = new TextDecoder().decode(base64UrlToBytes(payloadB64));
    const parsed = JSON.parse(jsonText) as {
      id?: string;
      email?: string;
      name?: string;
      role?: string;
      exp?: number;
    };

    if (!parsed.id || !parsed.email || !parsed.name || !parsed.role) {
      return null;
    }
    if (parsed.exp && Date.now() > parsed.exp) {
      return null;
    }

    // Backwards-compatible mapping if legacy BOOKING cookie is still active
    const normalizedRole =
      parsed.role === "BOOKING" ? "EDITORIAL" : parsed.role;

    if (!VALID_ROLES.has(normalizedRole as SharedAuthGroup)) {
      return null;
    }

    return {
      id: parsed.id,
      email: parsed.email,
      name: parsed.name,
      role: normalizedRole as SharedAuthGroup,
    };
  } catch {
    return null;
  }
}
