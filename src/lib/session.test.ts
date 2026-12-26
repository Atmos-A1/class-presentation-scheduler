import { describe, expect, it } from "vitest";
import {
  SESSION_TTL_SECONDS,
  createSessionToken,
  verifySessionToken,
} from "@/lib/session";

const SECRET = "test-session-secret";

describe("admin session token", () => {
  it("signs and verifies a fresh token", async () => {
    const now = 1_700_000_000;
    const token = await createSessionToken(SECRET, now);
    expect(await verifySessionToken(token, SECRET, now + 1)).toBe(true);
    expect(token.split(".")).toHaveLength(3);
  });

  it("rejects expired tokens", async () => {
    const now = 1_700_000_000;
    const token = await createSessionToken(SECRET, now);
    expect(
      await verifySessionToken(token, SECRET, now + SESSION_TTL_SECONDS + 1),
    ).toBe(false);
  });

  it("rejects tampered tokens and wrong secrets", async () => {
    const now = 1_700_000_000;
    const token = await createSessionToken(SECRET, now);
    const [nonce, expires, sig] = token.split(".");
    expect(
      await verifySessionToken(`${nonce}.${Number(expires) + 60}.${sig}`, SECRET, now),
    ).toBe(false);
    expect(await verifySessionToken(token, "other-secret", now)).toBe(false);
    expect(await verifySessionToken("not-a-token", SECRET, now)).toBe(false);
    expect(await verifySessionToken(token, "", now)).toBe(false);
  });
});
