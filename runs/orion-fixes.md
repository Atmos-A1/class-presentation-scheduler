# Orion Presentations fixes — evidence

Scope: data integrity/drafts, single date source + draw rules, instant admin
state, admin dashboard + current-sprint anchor, topic-generation overhaul,
privacy-safe usage logs. Working tree only; nothing committed or deployed.

## Commands (local)

- `npm run typecheck` — PASS
- `npm run lint` — PASS (0 errors, 0 warnings)
- `npm test` — PASS, 10 files / 86 tests
- `DATABASE_URL= npm run build` — PASS (21 routes incl. `/privacy`,
  `/admin/usage`, `/api/usage`). Build must run with the DB disconnected until
  migration `0001_orion_fixes.sql` is applied: against the live DB it fails
  prerender on the not-yet-existing `topics.area` column.
- `npm run check:ui` — NOT RUN against the live DB (would need the migration
  applied to a test DB). `scripts/check-ui.cjs` was updated for the new flows
  (undated sprint creation, explicit date-range fill, count-stays-empty,
  delete-all-drafts, `/privacy`, `/admin/usage`, usage-row cleanup).

## Verdicts

- verifier: typecheck/lint/tests PASS. Its build step was permission-denied
  in its sandbox (`Permission denied: shell`), so it reported RED on that
  alone; the same build was run green locally (above).
- reviewer: first pass 6 BLOCKERS → all fixed (usage allowlist + recorder out
  of the server-actions surface, context-field lints, case-insensitive
  copy-merge with `onConflictDoNothing().returning()`, disabled controls
  while saving incl. `ConfirmButton`, inline count error with hint +
  `aria-describedby`, register/domain-diagram rewrite) plus minors
  (transactional `removeTopic`/`deleteAllTopicDrafts` with sprint locks,
  Stage 1 accept re-validates active topics under the sprint lock, skipped
  drafts kept in review, DeepSeek 60s timeout, single-source ranges with
  empty-range guards, migration de-dupe pre-flight). Re-audit:
  `VERDICT: NO BLOCKERS`.
- ui-inspector: `VERDICT: CLEAN` on the no-DB preview (home, `/privacy`,
  `/archive`, login at 1440/375 light+dark, no horizontal overflow). Its P2
  privacy-spacing/line-length nits were fixed (`.c2-privacy` rhythm +
  `max-width`); login gained a hidden `autocomplete="username"` field.

## Accepted deviations / shortcuts

- Count-field validation is inline-only (no top-of-page error summary with
  focus move). The inline `role="alert"` message satisfies WCAG error
  identification for this single-field client-side validation.
- Usage retention prunes opportunistically (at most hourly per instance on
  beacon calls, plus a full prune on the admin report) instead of a scheduled
  cron — `shortcut:` documented in `src/lib/usage-store.ts`.
- No DB-integration tests for bulk save / delete-all / copy-merge (no test DB
  provisioned); `check-ui.cjs` covers them once run against a migrated DB.
- Register gained UC-CPS-26…28; the use-case drawio still shows 25 cases —
  diagram refresh tracked here.

## Migration applied (2026-12-29, owner-approved)

- Pre-migration dump verified readable:
  `~/backups/class-presentation-scheduler/backup-20261229T021504.dump`
  (478 KB, via session pooler; no libpq service file exists on this machine
  and the direct host is IPv6-unreachable from here).
- `drizzle/0001_orion_fixes.sql` applied once via `psql`: pre-flight
  soft-removed 8 later case-insensitive duplicate active titles, then columns,
  `topic_generation_state`/`usage_events`/`usage_daily`, both indexes and the
  area check constraint were created. `drizzle/rls-policies.sql` applied;
  RLS confirmed enabled on the three new tables.
- Dev server relaunched on http://localhost:3000 against the live DB;
  `/`, `/privacy`, `/admin/login` return 200 with real data.

## Deploy checklist (remaining)

1. Build + deploy the commit; run `npm run check:ui` against a test DB (or
   accept the production run with its built-in cleanup).
2. Confirm `DEEPSEEK_API_KEY` is set in the deployed environment.
