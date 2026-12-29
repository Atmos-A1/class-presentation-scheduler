import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/require-admin", () => ({
  requireAdmin: vi.fn(async () => undefined),
}));
vi.mock("@/db", () => ({ db: null }));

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

  function topicsReply(topics: Array<Record<string, unknown>>) {
    return JSON.stringify({ topics });
  }

  function topic(title: string, area = "Software Requirements") {
    return {
      title,
      area,
      concept: `The core idea behind ${title}`,
      brief: "One plain sentence about why it matters for software products.",
      product_link: "It shows up when a product team makes a delivery decision.",
      context: null,
    };
  }

  it("returns reviewed draft titles with mapped disciplines", async () => {
    process.env.DEEPSEEK_API_KEY = "test-key";
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        calls += 1;
        // First reply uses a wrong area for slot 1; the repair reply (failed
        // slots only) fixes it.
        if (calls === 1) {
          return deepseekReply(
            topicsReply([
              topic("CORS and same-origin policy", "Software Security"),
              topic("TLS handshakes", "Software Architecture"),
            ]),
          );
        }
        return deepseekReply(
          topicsReply([topic("CORS and same-origin policy")]),
        );
      }),
    );
    const drafts = await generateTopics("web security", 2);
    expect(drafts.map((d) => d.title)).toEqual([
      "CORS and same-origin policy",
      "TLS handshakes",
    ]);
    // Software Requirements maps to the legacy Software Development discipline.
    expect(drafts[0].discipline).toBe("Software Development");
    expect(calls).toBe(2);
  });

  it("supports generating a single topic (count = 1)", async () => {
    process.env.DEEPSEEK_API_KEY = "test-key";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => deepseekReply(topicsReply([topic("Less is more")]))),
    );
    const drafts = await generateTopics("", 1);
    expect(drafts).toHaveLength(1);
    expect(drafts[0].title).toBe("Less is more");
  });

  it("rejects out-of-range counts before calling the API", async () => {
    process.env.DEEPSEEK_API_KEY = "test-key";
    const spy = vi.fn(async () => deepseekReply("{}"));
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
    await expect(generateTopics("", 2)).rejects.toThrow(/invalid topics/);
  });
});
