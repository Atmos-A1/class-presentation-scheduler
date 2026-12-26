import { describe, expect, it } from "vitest";
import {
  DEMO_MIDTERM_TODAY,
  DEMO_TODAY,
  getDemoArchivedSprint,
  getDemoArchivedSprints,
  getDemoCompleteSchedule,
  getDemoSchedule,
  getEmptyDemoSchedule,
} from "@/data/demo";
import { isWeekday } from "@/lib/schedule";
import { DISCIPLINES } from "@/types/schedule";

describe("demo fixture integrity", () => {
  const showcase = getDemoSchedule();
  const allSprints = [
    ...showcase.archive,
    showcase.current!,
    showcase.upNext!,
  ];

  it("builds three complete 30-slot sprints with weekday dates in order", () => {
    expect(allSprints).toHaveLength(3);
    for (const sprint of allSprints) {
      expect(sprint.slots).toHaveLength(30);
      expect(sprint.slotCount).toBe(30);
      for (const [index, slot] of sprint.slots.entries()) {
        expect(isWeekday(slot.date)).toBe(true);
        if (index > 0) {
          expect(slot.date > sprint.slots[index - 1].date).toBe(true);
        }
      }
    }
  });

  it("uses unique topics and a layered 20-plus-10 presenter pattern per sprint", () => {
    for (const sprint of allSprints) {
      const topicIds = new Set(sprint.slots.map((slot) => slot.topic.id));
      expect(topicIds.size).toBe(30);

      const names = sprint.slots.map((slot) => slot.presenter.name);
      const firstPass = names.slice(0, 20);
      expect(new Set(firstPass).size).toBe(20);
      for (const repeated of names.slice(20)) {
        expect(firstPass).toContain(repeated);
      }
    }
  });

  it("spreads every sprint across all eight computing disciplines", () => {
    for (const sprint of allSprints) {
      const used = new Set(sprint.slots.map((slot) => slot.topic.discipline));
      expect([...used].sort()).toEqual([...DISCIPLINES].sort());
    }
  });

  it("stages completed, today, and upcoming rows in the showcase", () => {
    const current = showcase.current!;
    expect(current.slots.filter((slot) => slot.completed)).toHaveLength(26);
    expect(showcase.nextSlot?.date).toBe(DEMO_TODAY);
    expect(showcase.nextSlot?.completed).toBe(false);
    expect(showcase.nextSlot?.topic.title).toBe("Rate Limits and Backpressure");
    expect(showcase.upNext?.slots.every((slot) => !slot.completed)).toBe(true);
    expect(showcase.archive[0].slots.every((slot) => slot.completed)).toBe(
      true,
    );
  });

  it("stages the mid-term preview with 12 completed and no Up next", () => {
    const midterm = getDemoSchedule(DEMO_MIDTERM_TODAY);
    expect(
      midterm.current?.slots.filter((slot) => slot.completed),
    ).toHaveLength(12);
    expect(midterm.upNext).toBeNull();
  });

  it("stages a complete current sprint with no next slot and Up next revealed", () => {
    const complete = getDemoCompleteSchedule();
    expect(complete.current?.id).toBe("sprint-2");
    expect(
      complete.current?.slots.every((slot) => slot.completed),
    ).toBe(true);
    expect(complete.nextSlot).toBeNull();
    expect(complete.upNext?.id).toBe("sprint-3");
    expect(complete.archive.map((sprint) => sprint.id)).toEqual(["sprint-1"]);
  });

  it("builds an empty public schedule for the no-sprint edge state", () => {
    const empty = getEmptyDemoSchedule();
    expect(empty.current).toBeNull();
    expect(empty.upNext).toBeNull();
    expect(empty.nextSlot).toBeNull();
    expect(empty.archive).toEqual([]);
  });

  it("resolves only archived sprints for archive detail pages", () => {
    expect(getDemoArchivedSprints().map((sprint) => sprint.id)).toEqual([
      "sprint-1",
    ]);
    expect(getDemoArchivedSprint("sprint-1")?.name).toBe("Sprint 1");
    expect(getDemoArchivedSprint("sprint-2")).toBeUndefined();
  });
});
