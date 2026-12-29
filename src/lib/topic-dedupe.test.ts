import { describe, expect, it } from "vitest";
import {
  findDuplicateTopic,
  formatTopicAvoidList,
  topicTextSimilarity,
} from "@/lib/topic-dedupe";

describe("topicTextSimilarity", () => {
  it("scores identical titles as 1 regardless of case/punctuation", () => {
    expect(
      topicTextSimilarity("Caching for Slow Networks", "caching for slow networks!"),
    ).toBe(1);
  });

  it("scores a near rewording high and an unrelated title low", () => {
    const reworded = topicTextSimilarity(
      "Caching for slow networks",
      "Caching strategies for slow networks",
    );
    const unrelated = topicTextSimilarity(
      "Caching for slow networks",
      "Ethics of automated grading",
    );
    expect(reworded).toBeGreaterThan(0.6);
    expect(unrelated).toBeLessThan(0.3);
  });
});

describe("findDuplicateTopic", () => {
  const pool = [
    { title: "Caching for Slow Networks", concept: " Serving repeat requests locally" },
    { title: "Ethics of Automated Grading", concept: "Fairness in machine marking" },
  ];

  it("flags an exact title repeat", () => {
    expect(
      findDuplicateTopic({ title: "caching for slow networks" }, pool)?.title,
    ).toBe("Caching for Slow Networks");
  });

  it("flags a repeated concept even with a new title", () => {
    expect(
      findDuplicateTopic(
        { title: "Fresh wording about speed", concept: "Serving repeat requests locally" },
        pool,
      )?.title,
    ).toBe("Caching for Slow Networks");
  });

  it("allows a genuinely different topic", () => {
    expect(
      findDuplicateTopic(
        { title: "Designing backups that actually restore", concept: "Recovery drills" },
        pool,
      ),
    ).toBeNull();
  });
});

describe("formatTopicAvoidList", () => {
  it("dedupes by normalized title and includes concepts", () => {
    expect(
      formatTopicAvoidList([
        { title: "Caching", concept: "local copies" },
        { title: "caching!", concept: "dup" },
        { title: "  " },
      ]),
    ).toEqual(["Caching (concept: local copies)"]);
  });
});
