import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

/** Verifies the signed admin session cookie for server actions and layouts. */
export async function isAdminSession(): Promise<boolean> {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret) return false;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return false;
  return verifySessionToken(token, secret);
}

export async function requireAdmin(): Promise<void> {
  if (!(await isAdminSession())) {
    throw new Error("Unauthorized");
  }
}
