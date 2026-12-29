import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  createSessionToken,
  verifySessionToken,
} from "@/lib/session";

const LOGIN_PATH = "/admin/login";

/** Guards every /admin route with the signed session cookie and refreshes it on activity. */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const secret = process.env.ADMIN_SESSION_SECRET ?? "";
  const token = request.cookies.get(SESSION_COOKIE)?.value ?? "";
  const valid = secret ? await verifySessionToken(token, secret) : false;

  if (pathname === LOGIN_PATH) {
    if (valid) {
      return NextResponse.redirect(new URL("/admin", request.url));
    }
    return NextResponse.next();
  }

  if (!valid) {
    const loginUrl = new URL(LOGIN_PATH, request.url);
    loginUrl.searchParams.set("from", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const response = NextResponse.next();
  // Only mint a fresh token when the current one is past half its TTL, so we
  // do not churn cookies on every admin navigation.
  const parts = token.split(".");
  const expiresAt = parts.length === 3 ? Number(parts[1]) : 0;
  const nowSeconds = Math.floor(Date.now() / 1000);
  const halfTtl = Math.floor(SESSION_TTL_SECONDS / 2);
  if (!expiresAt || expiresAt - nowSeconds > halfTtl) {
    return response;
  }
  const refreshed = await createSessionToken(secret);
  response.cookies.set(SESSION_COOKIE, refreshed, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  return response;
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
