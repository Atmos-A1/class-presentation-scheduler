import { describe, expect, it } from "vitest";
import {
  INITIAL_TOPIC_STATE,
  NIGERIA_AREA,
  PSYCHOLOGY_AREA,
  SWEBOK_AREAS,
  TOPIC_ANGLES,
  disciplineForArea,
  isTopicArea,
  planTopicBatch,
} from "@/lib/topic-planning";

function bucketOf(area: string): "swebok" | "psychology" | "nigeria" {
  if (area === PSYCHOLOGY_AREA) return "psychology";
  if (area === NIGERIA_AREA) return "nigeria";
  return "swebok";
}

describe("planTopicBatch", () => {
  it("mixes roughly 70/15/15 over a full batch", () => {
    const plan = planTopicBatch(60, INITIAL_TOPIC_STATE);
    const counts = { swebok: 0, psychology: 0, nigeria: 0 };
    for (const slot of plan.slots) counts[bucketOf(slot.area)] += 1;
    expect(counts).toEqual({ swebok: 42, psychology: 9, nigeria: 9 });
    expect(plan.slots).toHaveLength(60);
  });

  it("keeps the mix across small batches via persisted state", () => {
    const first = planTopicBatch(10, INITIAL_TOPIC_STATE);
    const second = planTopicBatch(10, first.nextState);
    const counts = { swebok: 0, psychology: 0, nigeria: 0 };
    for (const slot of [...first.slots, ...second.slots]) {
      counts[bucketOf(slot.area)] += 1;
    }
    expect(counts).toEqual({ swebok: 14, psychology: 3, nigeria: 3 });
  });

  it("rotates SWEBOK areas and angles without repeating immediately", () => {
    const plan = planTopicBatch(20, INITIAL_TOPIC_STATE);
    const swebokAreas = plan.slots
      .filter((slot) => bucketOf(slot.area) === "swebok")
      .map((slot) => slot.area);
    expect(swebokAreas).toEqual(
      SWEBOK_AREAS.slice(0, swebokAreas.length),
    );
    expect(plan.slots.map((slot) => slot.angle)).toEqual(
      Array.from({ length: 20 }, (_, i) => TOPIC_ANGLES[i % TOPIC_ANGLES.length]),
    );
  });

  it("plans a single topic in the first SWEBOK slot", () => {
    const plan = planTopicBatch(1, INITIAL_TOPIC_STATE);
    expect(plan.slots).toEqual([
      { area: SWEBOK_AREAS[0], angle: TOPIC_ANGLES[0], focus: null },
    ]);
  });

  it("rejects out-of-range counts", () => {
    expect(() => planTopicBatch(0, INITIAL_TOPIC_STATE)).toThrow(/Count must be/);
    expect(() => planTopicBatch(61, INITIAL_TOPIC_STATE)).toThrow(/Count must be/);
    expect(() => planTopicBatch(1.5, INITIAL_TOPIC_STATE)).toThrow(/Count must be/);
  });
});

describe("area taxonomy", () => {
  it("accepts only the allowed labels", () => {
    expect(isTopicArea("Software Testing")).toBe(true);
    expect(isTopicArea("Behavioural Psychology")).toBe(true);
    expect(isTopicArea("Building in Nigeria")).toBe(true);
    expect(isTopicArea("Web Dev")).toBe(false);
    expect(isTopicArea(42)).toBe(false);
  });

  it("maps areas to legacy disciplines", () => {
    expect(disciplineForArea("Software Security")).toBe("Security and Privacy");
    expect(disciplineForArea("Software Testing")).toBe("Software Development");
    expect(disciplineForArea(PSYCHOLOGY_AREA)).toBe("Human-Computer Interaction");
    expect(disciplineForArea(NIGERIA_AREA)).toBe("Information Management");
  });
});
