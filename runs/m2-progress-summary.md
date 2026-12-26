# M5 Progress Summary — 2026-12-25

## Status
M5 in progress: backend wired to Supabase, secure auth/rate limiting, full owner admin (settings, roster, topics, sprints, dates, Stage 1/2 draws, lifecycle), production DB-backed public pages, no demo fixtures or `/preview/*` in production. Deployment (Vercel) not started.

## Gates (latest)
- `npm run typecheck` — PASS
- `npm run lint` — 0 errors, 0 warnings
- `npm test` — 46/46 PASS (5 files)
- `npm run build` — PASS (17 routes, Next 16 Cache Components)
- `npm run check:ui` — 61/61 PASS (auth/rate limit, settings/cache invalidation, roster, sprint CRUD, dates, topic bank, Stage 1/2 draws, ADR-007 date invalidation, publish/complete/undo/archive/reopen/unpublish/delete, archive snapshots, public pages/dialog, empty state, 404s, 320px reflow)

## M5 Work Completed
- Security/auth: `src/lib/session.ts`, `src/lib/require-admin.ts`, `src/proxy.ts` (guards `/admin*`, 307 redirect, cookie refresh), `src/actions/auth.ts` (scrypt n=16384, DB-backed IP-hashed rate limit 5/15min, cookie clear on success).
- Audit + cache invalidation: `src/lib/audit.ts` wired into all mutations; `updateTag(PUBLIC_SCHEDULE_TAG)` in all admin mutations; public builder `"use cache"` + `cacheLife("minutes")` + `cacheTag("public-schedule")`.
- Actions: `src/actions/sprints.ts` (sprint/dates/draw/lifecycle/publish/archive snapshots/reopen, ADR-007 date clear), `settings.ts`, `roster.ts`, `topics.ts` (manual add, DeepSeek + local fallbacks, draws), `src/lib/m3-rules.ts` Stage 2 pair→date.
- Admin pages DB-backed: `/admin`, `/admin/login`, `/admin/settings`, `/admin/roster`, `/admin/topics` (manual add + discipline), `/admin/sprints`, `/admin/sprints/new`, `/admin/sprint-dates`, `/admin/sprint-lifecycle`, `/admin/stage-1`, `/admin/stage-2`; `AdminNav`.
- Public/demo cleanup: deleted `src/app/preview/[state]/page.tsx`; removed demo strip/banner/footer/copy; layout + `not-found.tsx` + archive detail metadata read DB; 17 routes, no `/preview`.
- `scripts/check-ui.cjs` rewritten: `gotoPage` uses `waitUntil: "load"` + short wait; scoped DB cleanup in `finally`; expects production empty public state; diagnostics improved.
- Docs: `runs/runbook.md` and `AGENTS.md` updated to M5 state.

## Known Limitations / Next
- Vercel deployment not started.
- Admin UI overhaul gates complete (ui-inspector CLEAN, reviewer NO BLOCKERS, direct verifier run PASS, check:ui 56/56) — see `runs/m5-admin-ui-gates.md`; contact sheet `runs/ui-audit/index.html`. Awaiting owner verification before deployment.
- Production DB intentionally empty except `site_settings` row; no demo fixtures in production routes.