# Step 2 — date rules

Implemented:
- Start date must be today or later and in the current year (Africa/Lagos).
- End date may fall in the next year.
- Sprint window is 30 calendar days: end = start + 29 days.
- Native date inputs use min/max for start date.
- Server validates start date and window.
- Added `sprints.date_window_start` and `sprints.date_window_end`.
- Migration `drizzle/0002_date_rules.sql` applied.
- Completion is no longer silently cleared by date mutations; confirmation is required when completed slots would be affected.
- Stage 1 feasibility now blocks one presenter with more than one topic.

Tests:
- `src/lib/date-rules.test.ts`: 2 tests pass.
- Full suite: 12 files, 90 tests pass.
- typecheck and lint pass.

Not yet implemented:
- custom two-month date picker (planned step 5)
- holidays (planned step 4)
- undated Stage 2 acceptance (planned step 3)
