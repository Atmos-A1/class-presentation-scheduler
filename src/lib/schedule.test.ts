import { describe, expect, it } from "vitest";
import {
  addDays,
  buildWeekdayDates,
  findNextSlot,
  formatDateRange,
  formatSprintRange,
  formatDayNumber,
  formatFullDate,
  formatMonthShort,
  formatWeekdayShort,
  getProgressPercent,
  getTodayInTimeZone,
  groupSlotsByWeek,
  isUpNextRevealed,
  isWeekday,
  selectSchedule,
} from "@/lib/schedule";
import {
  DEMO_COURSE_TITLE,
  DEMO_MIDTERM_TODAY,
  DEMO_TODAY,
  getDemoCompleteSchedule,
  getDemoSchedule,
} from "@/data/demo";
import type { Sprint } from "@/types/schedule";

describe("calendar dates", () => {
  it("adds days across month and year boundaries", () => {
    expect(addDays("2026-03-30", 2)).toBe("2026-04-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("rejects impossible calendar dates", () => {
    expect(() => addDays("2026-02-31", 0)).toThrow();
    expect(() => addDays("2026-13-01", 0)).toThrow();
  });

  it("recognises weekdays only", () => {
    expect(isWeekday("2026-03-31")).toBe(true);
    expect(isWeekday("2026-04-04")).toBe(false);
  });

  it("fills consecutive weekdays and skips weekends", () => {
    expect(buildWeekdayDates("2026-02-23", 6)).toEqual([
      "2026-02-23",
      "2026-02-24",
      "2026-02-25",
      "2026-02-26",
      "2026-02-27",
      "2026-03-02",
    ]);
    expect(buildWeekdayDates("2026-02-28", 1)).toEqual(["2026-03-02"]);
    expect(() => buildWeekdayDates("2026-02-23", 0)).toThrow();
  });
});

describe("display formatting", () => {
  it("formats day parts and full dates with Intl", () => {
    expect(formatWeekdayShort("2026-03-31")).toBe("Tue");
    expect(formatDayNumber("2026-03-31")).toBe("31");
    expect(formatMonthShort("2026-03-31")).toBe("Mar");
    expect(formatFullDate("2026-03-31")).toBe("Tue 31 Mar");
  });

  it("formats compact, cross-month, and sprint ranges", () => {
    expect(formatDateRange("2026-03-23", "2026-03-27")).toBe("23–27 Mar");
    expect(formatDateRange("2026-03-30", "2026-04-03")).toBe(
      "30 Mar – 3 Apr",
    );
    expect(formatDateRange("2026-12-30", "2027-01-05")).toBe(
      "30 Dec 2026 – 5 Jan 2027",
    );
    expect(formatSprintRange("2026-02-23", "2026-04-03")).toBe(
      "23 Feb – 3 Apr 2026",
    );
    expect(formatSprintRange("2026-12-30", "2027-01-05")).toBe(
      "30 Dec 2026 – 5 Jan 2027",
    );
  });

  it("derives the local calendar date from the class timezone", () => {
    const lateUtc = new Date("2026-03-31T23:30:00.000Z");
    expect(getTodayInTimeZone(lateUtc, "Africa/Lagos")).toBe("2026-04-01");
    expect(getTodayInTimeZone(lateUtc, "UTC")).toBe("2026-03-31");
  });
});

describe("schedule grouping and next slot", () => {
  it("groups slots into numbered Monday-based weeks", () => {
    const schedule = getDemoSchedule();
    const groups = groupSlotsByWeek(schedule.current!.slots);
    expect(groups).toHaveLength(6);
    expect(groups[0]).toMatchObject({
      weekNumber: 1,
      startDate: "2026-02-23",
      endDate: "2026-02-27",
    });
    expect(groups[5]).toMatchObject({
      weekNumber: 6,
      startDate: "2026-03-30",
      endDate: "2026-04-03",
    });
  });

  it("picks the earliest incomplete slot in date order, including overdue slots", () => {
    const current = getDemoSchedule().current!;
    const midtermCurrent = getDemoSchedule(DEMO_MIDTERM_TODAY).current!;
    expect(findNextSlot(current)?.date).toBe("2026-03-31");
    expect(findNextSlot(midtermCurrent)?.date).toBe("2026-03-11");
    const allDone: Sprint = {
      ...current,
      slots: current.slots.map((slot) => ({ ...slot, completed: true })),
    };
    expect(findNextSlot(allDone)).toBeNull();
    expect(getProgressPercent(allDone)).toBe(100);

    const completeSchedule = getDemoCompleteSchedule();
    const completed = completeSchedule.current!;
    const withOverdueGap: Sprint = {
      ...completed,
      slots: completed.slots.map((slot, index) =>
        index === 0 ? { ...slot, completed: false } : slot,
      ),
    };
    const lateToday = selectSchedule(
      [withOverdueGap],
      DEMO_COURSE_TITLE,
      "Africa/Lagos",
      "2026-04-10",
    );
    expect(lateToday.nextSlot?.date).toBe("2026-02-23");
  });

  it("reveals Up next only inside the final three calendar days", () => {
    expect(isUpNextRevealed("2026-03-30", "2026-04-03")).toBe(false);
    expect(isUpNextRevealed("2026-03-31", "2026-04-03")).toBe(true);
    expect(isUpNextRevealed("2026-04-01", "2026-04-03")).toBe(true);
  });

  it("honours the configured reveal lead days from site settings", () => {
    expect(isUpNextRevealed("2026-03-20", "2026-03-20", 0)).toBe(true);
    expect(isUpNextRevealed("2026-03-19", "2026-03-20", 0)).toBe(false);
    expect(isUpNextRevealed("2026-03-15", "2026-03-20", 5)).toBe(true);
    expect(isUpNextRevealed("2026-03-14", "2026-03-20", 5)).toBe(false);
    const demo = getDemoSchedule(DEMO_MIDTERM_TODAY);
    const wide = selectSchedule(
      [demo.current!, demo.upNext ?? { ...demo.current!, id: "next", name: "Next", startDate: "2026-04-06", endDate: "2026-04-10" }],
      DEMO_COURSE_TITLE,
      "Africa/Lagos",
      demo.today,
      30,
    );
    expect(wide.upNext).not.toBeNull();
  });
});

describe("public schedule selection", () => {
  it("shows the earliest published sprint as current and the next when revealed", () => {
    const schedule = getDemoSchedule();
    expect(schedule.current?.id).toBe("sprint-2");
    expect(schedule.upNext?.id).toBe("sprint-3");
    expect(schedule.archive.map((sprint) => sprint.id)).toEqual(["sprint-1"]);
    expect(schedule.nextSlot?.date).toBe(DEMO_TODAY);
  });

  it("hides Up next before the reveal window opens", () => {
    const midterm = getDemoSchedule(DEMO_MIDTERM_TODAY);
    expect(midterm.current?.id).toBe("sprint-2");
    expect(midterm.upNext).toBeNull();
    expect(midterm.nextSlot?.date).toBe(DEMO_MIDTERM_TODAY);
  });

  it("returns empty public state when no sprints are published", () => {
    const empty = selectSchedule(
      [],
      DEMO_COURSE_TITLE,
      "Africa/Lagos",
      DEMO_TODAY,
    );
    expect(empty.current).toBeNull();
    expect(empty.upNext).toBeNull();
    expect(empty.nextSlot).toBeNull();
    expect(empty.archive).toEqual([]);
  });

  it("places undated published sprints after dated ones, by publish time", () => {
    const demo = getDemoSchedule();
    const undatedNewer: Sprint = {
      ...demo.current!,
      id: "sprint-undated-new",
      name: "Undated New",
      startDate: "",
      endDate: "",
      publishedAt: "2026-05-02T09:00:00.000Z",
    };
    const undatedOlder: Sprint = {
      ...demo.current!,
      id: "sprint-undated-old",
      name: "Undated Old",
      startDate: "",
      endDate: "",
      publishedAt: "2026-05-01T09:00:00.000Z",
    };
    const result = selectSchedule(
      [undatedNewer, undatedOlder, demo.current!, demo.upNext!],
      DEMO_COURSE_TITLE,
      "Africa/Lagos",
      DEMO_TODAY,
    );
    // Dated sprint stays current; undated ones never jump ahead of it.
    expect(result.current?.id).toBe("sprint-2");

    const undatedOnly = selectSchedule(
      [undatedNewer, undatedOlder],
      DEMO_COURSE_TITLE,
      "Africa/Lagos",
      DEMO_TODAY,
    );
    expect(undatedOnly.current?.id).toBe("sprint-undated-old");
  });

  it("keeps archived sprints newest first and ignores drafts", () => {
    const demo = getDemoSchedule();
    const draft: Sprint = {
      ...demo.current!,
      id: "sprint-draft",
      name: "Draft",
      status: "draft",
      startDate: "2025-01-06",
    };
    const olderArchive: Sprint = {
      ...demo.archive[0],
      id: "sprint-0",
      startDate: "2025-09-01",
      endDate: "2025-10-10",
    };
    const result = selectSchedule(
      [draft, olderArchive, ...demo.archive, demo.current!, demo.upNext!],
      DEMO_COURSE_TITLE,
      "Africa/Lagos",
      DEMO_TODAY,
    );
    expect(result.current?.id).toBe("sprint-2");
    expect(result.archive.map((sprint) => sprint.id)).toEqual([
      "sprint-1",
      "sprint-0",
    ]);
  });
});
