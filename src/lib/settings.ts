// Pure validation for the owner-editable site settings.

export const ALLOWED_WEEKDAYS = [
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
  "Sun",
] as const;

export interface SettingsInput {
  courseTitle: string;
  timezone: string;
  activeWeekdays: string;
  revealLeadDays: number;
}

export function normalizeWeekdays(raw: string): string[] {
  const seen = new Set<string>();
  for (const part of raw.split(",")) {
    const token = part.trim().slice(0, 3);
    const match = ALLOWED_WEEKDAYS.find(
      (day) => day.toLowerCase() === token.toLowerCase(),
    );
    if (match) seen.add(match);
  }
  return ALLOWED_WEEKDAYS.filter((day) => seen.has(day));
}

/** Maps an ISO date's weekday to the short day name used by active_weekdays. */
export function weekdayName(isoDate: string): string {
  const day = new Date(`${isoDate}T12:00:00.000Z`).getUTCDay();
  return ALLOWED_WEEKDAYS[(day + 6) % 7];
}

export function validateSettings(input: SettingsInput): string[] {
  const errors: string[] = [];
  const title = input.courseTitle.trim();
  if (!title) errors.push("Course title is required.");
  if (title.length > 120) errors.push("Course title must be 120 characters or fewer.");

  try {
    new Intl.DateTimeFormat("en-US", { timeZone: input.timezone });
  } catch {
    errors.push("Timezone must be a valid IANA timezone (e.g. Africa/Lagos).");
  }

  if (normalizeWeekdays(input.activeWeekdays).length === 0) {
    errors.push("Select at least one active weekday.");
  }

  if (
    !Number.isInteger(input.revealLeadDays) ||
    input.revealLeadDays < 0 ||
    input.revealLeadDays > 30
  ) {
    errors.push("Reveal lead days must be a whole number between 0 and 30.");
  }
  return errors;
}
