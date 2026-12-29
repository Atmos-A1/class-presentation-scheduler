import { describe, expect, it, vi } from "vitest";
import {
  TOPIC_SYSTEM_PROMPT,
  buildTopicUserPrompt,
  generateTopicDrafts,
  type GenerateTopicsDeps,
} from "@/lib/topic-generation";
import type { TopicSlot } from "@/lib/topic-planning";

const SLOTS: TopicSlot[] = [
  { area: "Software Testing", angle: "failure", focus: null },
  { area: "Behavioural Psychology", angle: "people", focus: "trust" },
];

function topic(overrides: Record<string, unknown> = {}) {
  return {
    title: "Tests that catch the failures users feel",
    area: "Software Testing",
    concept: "Testing the failure users actually feel",
    brief: "A product earns trust when its worst failures are found before release.",
    product_link: "It appears in release checks before a mobile app ships.",
    context: null,
    ...overrides,
  };
}

function reply(topics: unknown[]): string {
  return JSON.stringify({ topics });
}

function deps(
  replies: string[],
  existing: Array<{ title: string; concept?: string | null }> = [],
): GenerateTopicsDeps & { calls: string[][] } {
  const calls: string[][] = [];
  let index = 0;
  return {
    calls,
    callModel: vi.fn(async (system: string, user: string) => {
      calls.push([system, user]);
      const replyText = replies[Math.min(index, replies.length - 1)];
      index += 1;
      return replyText;
    }),
    reservePlan: vi.fn(async () => SLOTS),
    loadExistingTopics: vi.fn(async () => existing),
  };
}

const PSYCH_TOPIC = topic({
  title: "Trust signals that survive a failed payment",
  area: "Behavioural Psychology",
  concept: "Trust after a failed payment",
  product_link: "It appears in checkout recovery screens.",
});

describe("generateTopicDrafts", () => {
  it("accepts strict slot-matching JSON", async () => {
    const d = deps([reply([topic(), PSYCH_TOPIC])]);
    const drafts = await generateTopicDrafts("guidance", 2, d);
    expect(drafts.map((draft) => draft.title)).toEqual([
      "Tests that catch the failures users feel",
      "Trust signals that survive a failed payment",
    ]);
    expect(drafts[0].discipline).toBe("Software Development");
    expect(d.calls).toHaveLength(1);
    expect(d.calls[0][0]).toBe(TOPIC_SYSTEM_PROMPT);
  });

  it("repairs an area mismatch once and then accepts", async () => {
    const wrong = reply([topic({ area: "Software Design" }), PSYCH_TOPIC]);
    // Repair replies contain only the failed slot(s).
    const right = reply([topic()]);
    const d = deps([wrong, right]);
    const drafts = await generateTopicDrafts("", 2, d);
    expect(drafts[0].area).toBe("Software Testing");
    expect(d.calls).toHaveLength(2);
    expect(d.calls[1][1]).toContain("previous_errors");
  });

  it("fails when the repair reply is still invalid JSON", async () => {
    const d = deps(["not json", "still not json"]);
    await expect(generateTopicDrafts("", 2, d)).rejects.toThrow(/invalid topics/);
    expect(d.calls).toHaveLength(2);
  });

  it("rejects duplicate, URL-bearing and tutorial-style topics", async () => {
    const duplicate = deps([
      reply([
        topic({ title: "Caching for Slow Networks", concept: "local copies" }),
        PSYCH_TOPIC,
      ]),
      reply([
        topic({ title: "Caching for Slow Networks", concept: "local copies" }),
      ]),
    ], [{ title: "Caching for Slow Networks", concept: "local copies" }]);
    await expect(generateTopicDrafts("", 2, duplicate)).rejects.toThrow(/duplicates/);

    const urlTopics = deps([
      reply([topic({ brief: "See https://example.com for details on this idea." }), PSYCH_TOPIC]),
      reply([topic({ brief: "See https://example.com for details on this idea." })]),
    ]);
    await expect(generateTopicDrafts("", 2, urlTopics)).rejects.toThrow(/URL/);

    const tutorial = deps([
      reply([topic({ title: "How to use a test runner" }), PSYCH_TOPIC]),
      reply([topic({ title: "How to use a test runner" })]),
    ]);
    await expect(generateTopicDrafts("", 2, tutorial)).rejects.toThrow(/tutorial/);
  });

  it("rejects banned content smuggled in the context field", async () => {
    const badContext = deps([
      reply([
        topic({ context: "About 95% of users lose data when power fails." }),
        PSYCH_TOPIC,
      ]),
      reply([topic({ context: "About 95% of users lose data when power fails." })]),
    ]);
    await expect(generateTopicDrafts("", 2, badContext)).rejects.toThrow(/statistic/);

    const statuteContext = deps([
      reply([
        topic({ context: "Covered by the Nigeria Data Protection Act 2023 rules." }),
        PSYCH_TOPIC,
      ]),
      reply([topic({ context: "Covered by the Nigeria Data Protection Act 2023 rules." })]),
    ]);
    await expect(generateTopicDrafts("", 2, statuteContext)).rejects.toThrow(/statute/);
  });

  it("rejects counts outside 1-60 before planning", async () => {
    const d = deps([reply([])]);
    await expect(generateTopicDrafts("", 0, d)).rejects.toThrow(/Count must be/);
    expect(d.reservePlan).not.toHaveBeenCalled();
  });
});

describe("prompts", () => {
  it("system prompt carries the mix, angles and honesty rules", () => {
    expect(TOPIC_SYSTEM_PROMPT).toContain("Software Testing");
    expect(TOPIC_SYSTEM_PROMPT).toContain("Behavioural Psychology");
    expect(TOPIC_SYSTEM_PROMPT).toContain("Building in Nigeria");
    expect(TOPIC_SYSTEM_PROMPT).toContain("trade-off");
    expect(TOPIC_SYSTEM_PROMPT).toContain("Do not invent");
    expect(TOPIC_SYSTEM_PROMPT).toContain('{"topics":');
  });

  it("user prompt lists slots, guidance and the avoid list", () => {
    const prompt = buildTopicUserPrompt(
      "focus on testing",
      SLOTS,
      [{ title: "Old Topic", concept: "old idea" }],
    );
    const parsed = JSON.parse(prompt) as {
      guidance: string;
      slots: Array<{ slot: number; area: string }>;
      avoid: string[];
    };
    expect(parsed.guidance).toBe("focus on testing");
    expect(parsed.slots.map((slot) => slot.area)).toEqual([
      "Software Testing",
      "Behavioural Psychology",
    ]);
    expect(parsed.avoid[0]).toContain("Old Topic");
  });
});
