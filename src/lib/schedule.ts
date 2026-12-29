import type {
  Sprint,
  PublicSchedule,
  Slot,
  WeekGroup,
} from "@/types/schedule";

export const REVEAL_DAYS_BEFORE_END = 3;

/** Builds a per-sprint min/max date range map from sprint_dates rows. */
export function dateRangesFromRows(
  rows: Array<{ sprint_id: string; date: string }>,
): Map<string, { start: string; end: string }> {
  const ranges = new Map<string, { start: string; end: string }>();
  for (const row of rows) {
    const current = ranges.get(row.sprint_id);
    if (!current) ranges.set(row.sprint_id, { start: row.date, end: row.date });
    else {
      if (row.date < current.start) current.start = row.date;
      if (row.date > current.end) current.end = row.date;
    }
  }
  return ranges;
}

const MS_PER_DAY = 86_400_000;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const ALLOWED_WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function parseIsoDate(date: string): Date {
  if (!ISO_DATE_PATTERN.test(date)) {
    throw new Error(`Invalid ISO date: ${date}`);
  }
  const parsed = new Date(`${date}T12:00:00.000Z`);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== date
  ) {
    throw new Error(`Invalid ISO date: ${date}`);
  }
  return parsed;
}

const WEEKDAY_SHORT = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  timeZone: "UTC",
});
const DAY_NUMERIC = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  timeZone: "UTC",
});
const MONTH_SHORT = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  timeZone: "UTC",
});

/** Adds calendar days to an ISO date (`YYYY-MM-DD`) without timezone drift. */
export function addDays(date: string, days: number): string {
  const next = new Date(parseIsoDate(date).getTime() + days * MS_PER_DAY);
  return next.toISOString().slice(0, 10);
}

/** Returns Monday = 0 through Sunday = 6 for an ISO calendar date. */
export function getWeekdayIndex(date: string): number {
  return (parseIsoDate(date).getUTCDay() + 6) % 7;
}

/** Returns true when an ISO calendar date falls Monday to Friday. */
export function isWeekday(date: string): boolean {
  return getWeekdayIndex(date) < 5;
}

/** Builds consecutive weekday dates, skipping weekends from the given start. */
export function buildWeekdayDates(startDate: string, count: number): string[] {
  if (!Number.isInteger(count) || count < 1) {
    throw new Error("count must be a positive integer");
  }
  const dates: string[] = [];
  let cursor = startDate;
  parseIsoDate(cursor);
  while (dates.length < count) {
    if (isWeekday(cursor)) {
      dates.push(cursor);
    }
    cursor = addDays(cursor, 1);
  }
  return dates;
}

/** Formats an ISO date as a short English weekday, e.g. `Tue`. */
export function formatWeekdayShort(date: string): string {
  return WEEKDAY_SHORT.format(parseIsoDate(date));
}

/** Formats an ISO date as its day of the month, e.g. `31`. */
export function formatDayNumber(date: string): string {
  return DAY_NUMERIC.format(parseIsoDate(date));
}

/** Formats an ISO date as a short English month, e.g. `Mar`. */
export function formatMonthShort(date: string): string {
  return MONTH_SHORT.format(parseIsoDate(date));
}

/** Formats an ISO date as `Tue 31 Mar` for labels and metadata. */
export function formatFullDate(date: string): string {
  return `${formatWeekdayShort(date)} ${formatDayNumber(date)} ${formatMonthShort(date)}`;
}

/** Formats a compact day-and-month range, adding years when they differ. */
export function formatDateRange(startDate: string, endDate: string): string {
  parseIsoDate(endDate);
  if (startDate === endDate) {
    return `${formatDayNumber(startDate)} ${formatMonthShort(startDate)}`;
  }

  const startYear = startDate.slice(0, 4);
  const endYear = endDate.slice(0, 4);
  if (startDate.slice(0, 7) === endDate.slice(0, 7)) {
    return `${formatDayNumber(startDate)}–${formatDayNumber(endDate)} ${formatMonthShort(endDate)}`;
  }
  if (startYear === endYear) {
    return `${formatDayNumber(startDate)} ${formatMonthShort(startDate)} – ${formatDayNumber(endDate)} ${formatMonthShort(endDate)}`;
  }
  return `${formatDayNumber(startDate)} ${formatMonthShort(startDate)} ${startYear} – ${formatDayNumber(endDate)} ${formatMonthShort(endDate)} ${endYear}`;
}

/** Formats a sprint's date range, always including a single year when both dates share it. */
export function formatSprintRange(startDate: string, endDate: string): string {
  const range = formatDateRange(startDate, endDate);
  return startDate.slice(0, 4) === endDate.slice(0, 4)
    ? `${range} ${startDate.slice(0, 4)}`
    : range;
}

/** Returns the first day of the month for an ISO date. */
export function monthStart(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

/** Returns the current calendar year in the class timezone. */
export function currentYear(timeZone: string, now: Date = new Date()): number {
  return Number(getTodayInTimeZone(now, timeZone).slice(0, 4));
}

/** Validates a sprint start date: ISO date, today or later, current year. */
export function isValidSprintStartDate(
  date: string,
  timeZone: string,
  activeWeekdays: string[] = ["Mon", "Tue", "Wed", "Thu", "Fri"],
  holidays: string[] = [],
  now: Date = new Date(),
): boolean {
  if (!ISO_DATE_PATTERN.test(date)) return false;
  try {
    parseIsoDate(date);
  } catch {
    return false;
  }
  const today = getTodayInTimeZone(now, timeZone);
  if (date < today) return false;
  if (date.slice(0, 4) !== today.slice(0, 4)) return false;
  if (!isActiveWeekday(date, activeWeekdays)) return false;
  if (isHoliday(date, holidays)) return false;
  return true;
}

/** Returns the inclusive window end for 30 active weekdays (weekends/holidays excluded). */
export function buildActiveWeekdayWindow(
  start: string,
  activeWeekdays: string[],
  count = 30,
  holidays: string[] = [],
): { start: string; end: string; dates: string[] } {
  const dates: string[] = [];
  let cursor = start;
  let guard = 0;
  while (dates.length < count && guard < 400) {
    const weekday = ALLOWED_WEEKDAYS[getWeekdayIndex(cursor)];
    if (activeWeekdays.includes(weekday) && !holidays.includes(cursor)) {
      dates.push(cursor);
    }
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  if (dates.length < count) {
    throw new Error("Could not find enough active weekdays for the sprint window.");
  }
  return { start, end: dates[dates.length - 1], dates };
}

export function sprintWindowEnd(start: string, activeWeekdays: string[] = [], holidays: string[] = []): string {
  if (activeWeekdays.length === 0) {
    // Backwards-compatible fallback only; callers should pass active weekdays.
    return addDays(start, 29);
  }
  return buildActiveWeekdayWindow(start, activeWeekdays, 30, holidays).end;
}

export function isActiveWeekday(date: string, activeWeekdays: string[]): boolean {
  return activeWeekdays.includes(ALLOWED_WEEKDAYS[getWeekdayIndex(date)]);
}

export function isHoliday(date: string, holidays: string[] = []): boolean {
  return holidays.includes(date);
}

/** Returns true when a date falls inside an inclusive sprint window. */
export function isDateInWindow(date: string, start: string, end: string): boolean {
  return date >= start && date <= end;
}

/** Resolves "today" as an ISO calendar date in the class timezone. */
export function getTodayInTimeZone(now: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  if (!year || !month || !day) {
    throw new Error("Could not resolve the local calendar date");
  }
  return `${year}-${month}-${day}`;
}

/** Groups date-sorted slots into numbered Monday-based weeks. */
export function groupSlotsByWeek(slots: Slot[]): WeekGroup[] {
  const sorted = [...slots].sort((a, b) => a.date.localeCompare(b.date));
  const groups: WeekGroup[] = [];
  let lastWeekKey: string | null = null;

  for (const slot of sorted) {
    const weekKey = addDays(slot.date, -getWeekdayIndex(slot.date));
    if (weekKey !== lastWeekKey) {
      groups.push({
        weekNumber: groups.length + 1,
        startDate: slot.date,
        endDate: slot.date,
        slots: [slot],
      });
      lastWeekKey = weekKey;
      continue;
    }
    const group = groups[groups.length - 1];
    group.endDate = slot.date;
    group.slots.push(slot);
  }

  return groups;
}

/** Counts slots marked complete in a sprint. */
export function getCompletedCount(sprint: Sprint): number {
  return sprint.slots.filter((slot) => slot.completed).length;
}

/** Returns whole-number completion between 0 and 100 for a sprint. */
export function getProgressPercent(sprint: Sprint): number {
  if (sprint.slotCount <= 0) {
    return 0;
  }
  const percent = Math.round((getCompletedCount(sprint) / sprint.slotCount) * 100);
  return Math.max(0, Math.min(100, percent));
}

/** Finds the earliest incomplete dated slot, including overdue slots. */
export function findNextSlot(sprint: Sprint): Slot | null {
  const next = [...sprint.slots]
    .filter((slot) => Boolean(slot.date))
    .sort((a, b) => a.date.localeCompare(b.date))
    .find((slot) => !slot.completed);
  return next ?? null;
}

/** Reveals the next sprint `revealDays` calendar days (default 3) before the current sprint ends. */
export function isUpNextRevealed(
  today: string,
  currentEndDate: string,
  revealDays: number = REVEAL_DAYS_BEFORE_END,
): boolean {
  return today >= addDays(currentEndDate, -revealDays);
}

function comparePublishedSprints(a: Sprint, b: Sprint): number {
  const aDated = Boolean(a.startDate);
  const bDated = Boolean(b.startDate);
  if (aDated && !bDated) return -1;
  if (!aDated && bDated) return 1;
  if (aDated && bDated) {
    return a.startDate.localeCompare(b.startDate) || a.id.localeCompare(b.id);
  }
  // Undated published sprints sort after dated ones, oldest publish first.
  return (
    (a.publishedAt ?? "").localeCompare(b.publishedAt ?? "") ||
    a.id.localeCompare(b.id)
  );
}

/** Builds the public schedule view model: current sprint, revealed next sprint, next slot, and archive. */
export function selectSchedule(
  sprints: Sprint[],
  courseTitle: string,
  timezone: string,
  today: string,
  revealLeadDays: number = REVEAL_DAYS_BEFORE_END,
): PublicSchedule {
  const published = sprints
    .filter((sprint) => sprint.status === "published")
    .sort(comparePublishedSprints);
  const current = published[0] ?? null;
  const candidateNext = published[1] ?? null;
  const currentIsTimed = Boolean(current && current.slots.every((slot) => slot.date));
  const candidateNextIsTimed = Boolean(
    candidateNext && candidateNext.slots.length > 0 && candidateNext.slots.every((slot) => slot.date),
  );
  const upNext =
    current &&
    Boolean(current.endDate) &&
    currentIsTimed &&
    candidateNext &&
    candidateNextIsTimed &&
    isUpNextRevealed(today, current.endDate, revealLeadDays)
      ? candidateNext
      : null;
  const archive = sprints
    .filter((sprint) => sprint.status === "archived")
    .sort(
      (a, b) =>
        b.endDate.localeCompare(a.endDate) ||
        b.startDate.localeCompare(a.startDate),
    );

  return {
    courseTitle,
    timezone,
    today,
    current,
    upNext,
    nextSlot: current ? findNextSlot(current) : null,
    archive,
  };
}
