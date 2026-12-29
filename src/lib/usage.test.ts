import { describe, expect, it } from "vitest";
import {
  dailyCutoff,
  normalizeUsagePath,
  rawCutoff,
  summarizeUsage,
  validateUsageEvent,
} from "@/lib/usage";

describe("normalizeUsagePath", () => {
  it("strips query and hash", () => {
    expect(normalizeUsagePath("/archive?x=1#top")).toBe("/archive");
    expect(normalizeUsagePath("/#current-sprint")).toBe("/");
  });

  it("collapses archive detail ids", () => {
    expect(normalizeUsagePath("/archive/abc-123")).toBe("/archive/detail");
  });

  it("rejects non-paths and non-allowlisted routes", () => {
    expect(normalizeUsagePath("https://evil.example/x")).toBeNull();
    expect(normalizeUsagePath("")).toBeNull();
    expect(normalizeUsagePath(42)).toBeNull();
    expect(normalizeUsagePath("/some-random-404/secret-token")).toBeNull();
  });

  it("collapses admin subroutes to one bucket", () => {
    expect(normalizeUsagePath("/admin/topics")).toBe("/admin");
    expect(normalizeUsagePath("/admin/usage")).toBe("/admin");
  });
});

describe("validateUsageEvent", () => {
  it("accepts a clean click with a slug label", () => {
    expect(
      validateUsageEvent({ kind: "click", path: "/", label: "slot-open" }),
    ).toEqual({ kind: "click", path: "/", label: "slot-open", durationMs: null });
  });

  it("buckets unsafe labels and drops identifiers from paths", () => {
    const event = validateUsageEvent({
      kind: "click",
      path: "/archive/some-uuid?token=secret",
      label: "E2E Presenter A",
    });
    expect(event?.path).toBe("/archive/detail");
    expect(event?.label).toBe("other");
  });

  it("requires a bounded duration for time_on_page only", () => {
    expect(
      validateUsageEvent({ kind: "time_on_page", path: "/", durationMs: 1500 })
        ?.durationMs,
    ).toBe(1500);
    expect(
      validateUsageEvent({ kind: "time_on_page", path: "/" }),
    ).toBeNull();
    expect(
      validateUsageEvent({ kind: "hover", path: "/" }),
    ).toBeNull();
  });
});

describe("retention cutoffs", () => {
  it("keeps raw events 30 days and daily totals 12 months", () => {
    const now = new Date("2026-12-29T12:00:00.000Z");
    expect(rawCutoff(now)).toBe("2026-11-29T12:00:00.000Z");
    expect(dailyCutoff(now)).toBe("2025-12-29");
  });
});

describe("summarizeUsage", () => {
  it("aggregates views, taps and time with improvement notes", () => {
    const summary = summarizeUsage([
      { kind: "page_view", path: "/", label: "", durationMs: null },
      { kind: "page_view", path: "/", label: "", durationMs: null },
      { kind: "click", path: "/", label: "slot-open", durationMs: null },
      { kind: "click", path: "/", label: "slot-open", durationMs: null },
      { kind: "time_on_page", path: "/", label: "", durationMs: 90_000 },
      { kind: "page_view", path: "/archive", label: "", durationMs: null },
    ]);
    expect(summary.pageViews).toBe(3);
    expect(summary.clicks).toBe(2);
    expect(summary.avgDurationMs).toBe(90_000);
    expect(summary.topPages[0]).toMatchObject({ path: "/", views: 2, clicks: 2 });
    expect(summary.topLabels[0]).toEqual({ label: "slot-open", count: 2 });
    expect(summary.improvements.join(" ")).toContain("slot-open");
  });

  it("returns a starter note when empty", () => {
    const summary = summarizeUsage([]);
    expect(summary.pageViews).toBe(0);
    expect(summary.improvements[0]).toContain("No usage recorded yet");
  });
});
