import { describe, expect, it } from "vitest";
import { normalizeWeekdays, validateSettings, weekdayName } from "@/lib/settings";

describe("site settings validation", () => {
  const valid = {
    courseTitle: "Software Engineering",
    timezone: "Africa/Lagos",
    activeWeekdays: "Mon,Wed,Fri",
    revealLeadDays: 3,
  };

  it("accepts valid settings and normalizes weekdays in canonical order", () => {
    expect(validateSettings(valid)).toEqual([]);
    expect(normalizeWeekdays("Fri, mon, WED, nope")).toEqual(["Mon", "Wed", "Fri"]);
    expect(normalizeWeekdays("funday")).toEqual([]);
  });

  it("rejects missing title, bad timezone, no weekdays, and out-of-range reveal days", () => {
    expect(validateSettings({ ...valid, courseTitle: "  " }).length).toBe(1);
    expect(validateSettings({ ...valid, timezone: "Mars/Olympus" }).length).toBe(1);
    expect(validateSettings({ ...valid, activeWeekdays: "Funday" }).length).toBe(1);
    expect(validateSettings({ ...valid, revealLeadDays: -1 }).length).toBe(1);
    expect(validateSettings({ ...valid, revealLeadDays: 31 }).length).toBe(1);
  });

  it("maps ISO dates to weekday names", () => {
    expect(weekdayName("2026-03-30")).toBe("Mon");
    expect(weekdayName("2026-03-31")).toBe("Tue");
    expect(weekdayName("2026-04-05")).toBe("Sun");
  });
});
