// Signed admin session tokens: `<nonce>.<expiresAtSec>.<base64url HMAC-SHA256>`.
// Web Crypto so both middleware (edge) and server actions (node) can share it.

export const SESSION_COOKIE = "c2_session";
export const SESSION_TTL_SECONDS = 12 * 60 * 60;

const encoder = new TextEncoder();

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> | null {
  try {
    const padded = value.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

async function importKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function createSessionToken(
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): Promise<string> {
  const nonce = crypto.randomUUID();
  const expiresAt = nowSeconds + SESSION_TTL_SECONDS;
  const payload = `${nonce}.${expiresAt}`;
  const signature = await crypto.subtle.sign(
    "HMAC",
    await importKey(secret),
    encoder.encode(payload),
  );
  return `${payload}.${toBase64Url(new Uint8Array(signature))}`;
}

export async function verifySessionToken(
  token: string,
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  if (!secret || !token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [nonce, expiresRaw, signatureRaw] = parts;
  const expiresAt = Number(expiresRaw);
  if (!nonce || !Number.isInteger(expiresAt) || expiresAt <= nowSeconds) {
    return false;
  }
  const signature = fromBase64Url(signatureRaw);
  if (!signature) return false;
  try {
    return await crypto.subtle.verify(
      "HMAC",
      await importKey(secret),
      signature,
      encoder.encode(`${nonce}.${expiresRaw}`),
    );
  } catch {
    return false;
  }
}
