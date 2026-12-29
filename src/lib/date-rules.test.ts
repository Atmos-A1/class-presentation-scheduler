import { describe, expect, it } from "vitest";
import {
  isValidSprintStartDate,
  sprintWindowEnd,
  isDateInWindow,
  getTodayInTimeZone,
  buildActiveWeekdayWindow,
  addDays,
} from "@/lib/schedule";

describe("sprint date rules", () => {
  it("accepts today or later in the current year", () => {
    const now = new Date("2026-12-29T12:00:00.000Z");
    expect(isValidSprintStartDate("2026-12-29", "Africa/Lagos", ["Mon", "Tue", "Wed", "Thu", "Fri"], [], now)).toBe(true);
    expect(isValidSprintStartDate("2026-12-31", "Africa/Lagos", ["Mon", "Tue", "Wed", "Thu", "Fri"], [], now)).toBe(true);
    expect(isValidSprintStartDate("2026-12-28", "Africa/Lagos", ["Mon","Tue","Wed","Thu","Fri"], [], now)).toBe(false);
    expect(isValidSprintStartDate("2027-01-01", "Africa/Lagos", ["Mon", "Tue", "Wed", "Thu", "Fri"], [], now)).toBe(false);
  });

  it("rejects a past start date and a next-year start date", () => {
    const now = new Date("2026-12-29T12:00:00.000Z");
    expect(isValidSprintStartDate("2026-12-28", "Africa/Lagos", ["Mon","Tue","Wed","Thu","Fri"], [], now)).toBe(false);
    expect(isValidSprintStartDate("2027-01-01", "Africa/Lagos", ["Mon", "Tue", "Wed", "Thu", "Fri"], [], now)).toBe(false);
  });

  it("accepts an end date in January", () => {
    const start = "2026-12-29";
    const end = sprintWindowEnd(start, ["Mon", "Tue", "Wed", "Thu", "Fri"]);
    expect(end).toBe("2027-02-08");
    expect(isDateInWindow("2027-01-01", start, end)).toBe(true);
  });

  it("accepts weekday 30 and rejects weekday 31", () => {
    const start = "2026-12-29";
    const active = ["Mon", "Tue", "Wed", "Thu", "Fri"];
    const end = sprintWindowEnd(start, active);
    const window = buildActiveWeekdayWindow(start, active, 30);
    expect(window.dates).toHaveLength(30);
    expect(isDateInWindow(window.dates[29], start, end)).toBe(true);
    expect(isDateInWindow(addDays(window.dates[29], 1), start, end)).toBe(false);
  });

  it("uses Africa/Lagos near midnight", () => {
    const now = new Date("2026-12-28T23:30:00.000Z");
    expect(getTodayInTimeZone(now, "Africa/Lagos")).toBe("2026-12-29");
    expect(isValidSprintStartDate("2026-12-29", "Africa/Lagos", ["Mon", "Tue", "Wed", "Thu", "Fri"], [], now)).toBe(true);
    expect(isValidSprintStartDate("2026-12-28", "Africa/Lagos", ["Mon","Tue","Wed","Thu","Fri"], [], now)).toBe(false);
  });

  it("skips public holidays and pushes the window end later", () => {
    const active = ["Mon", "Tue", "Wed", "Thu", "Fri"];
    const noHoliday = buildActiveWeekdayWindow("2026-12-29", active, 30);
    const withHoliday = buildActiveWeekdayWindow("2026-12-29", active, 30, ["2026-12-30"]);
    expect(withHoliday.dates).toHaveLength(30);
    expect(withHoliday.dates).not.toContain("2026-12-30");
    expect(withHoliday.end > noHoliday.end).toBe(true);
    expect(isValidSprintStartDate("2026-12-30", "Africa/Lagos", active, ["2026-12-30"], new Date("2026-12-29T12:00:00.000Z"))).toBe(false);
  });

  it("creates a 30-weekday window", () => {
    const active = ["Mon", "Tue", "Wed", "Thu", "Fri"];
    const end = sprintWindowEnd("2026-12-29", active);
    expect(end).toBe("2027-02-08");
    const window = buildActiveWeekdayWindow("2026-12-29", active, 30);
    expect(window.dates).toHaveLength(30);
    expect(window.dates[0]).toBe("2026-12-29");
  });
});
