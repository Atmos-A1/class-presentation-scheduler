import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/require-admin", () => ({
  requireAdmin: vi.fn(async () => undefined),
}));

import { generateTopics } from "@/actions/topics";

function deepseekReply(content: string, status = 200) {
  return new Response(
    JSON.stringify({ choices: [{ message: { content } }] }),
    { status, headers: { "Content-Type": "application/json" } },
  );
}

describe("generateTopics (DeepSeek drafts)", () => {
  const originalKey = process.env.DEEPSEEK_API_KEY;

  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalKey === undefined) delete process.env.DEEPSEEK_API_KEY;
    else process.env.DEEPSEEK_API_KEY = originalKey;
  });

  it("returns reviewed draft titles with normalized disciplines", async () => {
    process.env.DEEPSEEK_API_KEY = "test-key";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        deepseekReply(
          JSON.stringify([
            { title: "CORS and same-origin policy", discipline: "Security and Privacy" },
            { title: "TLS handshakes", discipline: "Unknown discipline" },
            { title: "Extra ignored draft", discipline: "Data Networks" },
          ]),
        ),
      ),
    );
    const drafts = await generateTopics("web security", 2);
    expect(drafts).toEqual([
      { title: "CORS and same-origin policy", discipline: "Security and Privacy" },
      { title: "TLS handshakes", discipline: "Software Development" },
    ]);
  });

  it("rejects out-of-range counts before calling the API", async () => {
    process.env.DEEPSEEK_API_KEY = "test-key";
    const spy = vi.fn(async () => deepseekReply("[]"));
    vi.stubGlobal("fetch", spy);
    await expect(generateTopics("", 0)).rejects.toThrow(/Count must be/);
    await expect(generateTopics("", 61)).rejects.toThrow(/Count must be/);
    expect(spy).not.toHaveBeenCalled();
  });

  it("surfaces API errors and malformed draft payloads", async () => {
    process.env.DEEPSEEK_API_KEY = "test-key";
    vi.stubGlobal("fetch", vi.fn(async () => deepseekReply("", 429)));
    await expect(generateTopics("", 2)).rejects.toThrow(/DeepSeek API error: 429/);

    vi.stubGlobal("fetch", vi.fn(async () => deepseekReply("not json")));
    await expect(generateTopics("", 2)).rejects.toThrow();
  });
});
