"use server";

import { createHash, scrypt, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { admin_login_attempts } from "@/db/schema";
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  createSessionToken,
} from "@/lib/session";
import { C2_COPY } from "@/content/copy";

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

// scrypt params locked in ADR-001: n=16384, r=8, p=1, dkLen=32
function scryptAsync(
  passphrase: string,
  salt: Buffer,
  keylen: number,
  params: { n: number; r: number; p: number },
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(passphrase, salt, keylen, params, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
}

async function verifyPassphrase(
  passphrase: string,
  storedHash: string,
): Promise<boolean> {
  const [saltHex, storedKeyHex] = storedHash.split(":");
  if (!saltHex || !storedKeyHex) return false;
  const salt = Buffer.from(saltHex, "hex");
  const expectedKey = Buffer.from(storedKeyHex, "hex");
  if (expectedKey.length !== 32) return false;
  const derivedKey = await scryptAsync(passphrase, salt, 32, {
    n: 16384,
    r: 8,
    p: 1,
  });
  return (
    derivedKey.length === expectedKey.length &&
    timingSafeEqual(derivedKey, expectedKey)
  );
}

function currentWindow(): { startIso: string; endMs: number } {
  const now = Date.now();
  const start = Math.floor(now / WINDOW_MS) * WINDOW_MS;
  return { startIso: new Date(start).toISOString(), endMs: start + WINDOW_MS };
}

async function checkRateLimit(key: string): Promise<{
  allowed: boolean;
  resetAt: Date;
}> {
  const { startIso, endMs } = currentWindow();
  if (!db) return { allowed: true, resetAt: new Date(endMs) };
  try {
    const [row] = await db
      .select({ attempts: admin_login_attempts.attempts })
      .from(admin_login_attempts)
      .where(
        and(
          eq(admin_login_attempts.key, key),
          eq(admin_login_attempts.window_start, startIso),
        ),
      )
      .limit(1);
    const attempts = row?.attempts ?? 0;
    return { allowed: attempts < MAX_ATTEMPTS, resetAt: new Date(endMs) };
  } catch {
    // Fail closed: a DB error must not disable the brute-force guard.
    return { allowed: false, resetAt: new Date(endMs) };
  }
}

async function recordFailedAttempt(key: string): Promise<void> {
  if (!db) return;
  const { startIso } = currentWindow();
  const nowIso = new Date().toISOString();
  try {
    await db
      .insert(admin_login_attempts)
      .values({
        key,
        window_start: startIso,
        attempts: 1,
        last_attempt_at: nowIso,
      })
      .onConflictDoUpdate({
        target: [admin_login_attempts.key, admin_login_attempts.window_start],
        set: {
          attempts: sql`${admin_login_attempts.attempts} + 1`,
          last_attempt_at: nowIso,
        },
      });
  } catch {
    // Best-effort rate limiting; never mask the auth response.
  }
}

async function clearAttempts(key: string): Promise<void> {
  if (!db) return;
  try {
    await db
      .delete(admin_login_attempts)
      .where(eq(admin_login_attempts.key, key));
  } catch {
    // Best-effort cleanup.
  }
}

async function clientRateKey(): Promise<string> {
  const requestHeaders = await headers();
  const forwarded = requestHeaders.get("x-forwarded-for");
  const ip =
    forwarded?.split(",")[0]?.trim() ||
    requestHeaders.get("x-real-ip")?.trim() ||
    "unknown";
  return createHash("sha256").update(ip).digest("hex").slice(0, 32);
}

export async function login(prevState: unknown, formData: FormData) {
  const raw = formData.get("passphrase");
  const passphrase = typeof raw === "string" ? raw : "";

  const storedHash = process.env.ADMIN_PASSPHRASE_HASH;
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!storedHash || !secret) {
    return { error: "Admin auth not configured. Set ADMIN_PASSPHRASE_HASH and ADMIN_SESSION_SECRET." };
  }

  const rateKey = await clientRateKey();
  const rate = await checkRateLimit(rateKey);
  if (!rate.allowed) {
    const minutes = Math.max(1, Math.ceil((rate.resetAt.getTime() - Date.now()) / 60000));
    return { error: `Too many attempts. Try again in ${minutes} minutes.` };
  }

  const valid = passphrase.length > 0 && (await verifyPassphrase(passphrase, storedHash));
  if (!valid) {
    await recordFailedAttempt(rateKey);
    return { error: C2_COPY.admin.loginInvalidPassphrase };
  }

  await clearAttempts(rateKey);
  const token = await createSessionToken(secret);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });

  redirect("/admin");
}

export async function logout() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
  redirect("/admin/login");
}
