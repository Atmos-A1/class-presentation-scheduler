# Class Presentation Scheduler — Milestone 1 Plan (Transitioning to M2)

## Goal (M1 — Complete)

Ship a polished, public, phone-first visual prototype of the Class Presentation
Scheduler using fictional demo data. M1 proves the public information architecture,
visual language, and topic-detail interaction. Real data, auth, and admin tooling
arrive in later milestones.

M1 is **locked and complete**. Evidence: `runs/m1-final-timetable.md`. All 63 UI
checks pass, 1076/1076 axe-core checks pass, verifier GREEN, reviewer NO
BLOCKERS, ui-inspector CLEAN.

## Goal (M2 — In Progress)

Replace fixtures with Supabase-backed data and give the owner a secure admin for
site settings, roster, and sprint shells/dates. M2 schema includes M3/M4
tables/columns up front.

Done when:
- Public `/`, `/archive`, `/archive/[sprintId]` read Postgres (empty state with no
  data; archive renders snapshots when present) in the locked Timetable UI.
- `/admin` passphrase login works (scrypt, 12h signed HttpOnly cookie, DB-backed
  5/15min rate limit, logout).
- Owner edits settings, manages presenters (name only), creates/edits/removes/restores/hard-deletes sprints, sets date range/generates weekday dates/edits date list.
- `/preview/*` removed; fixtures only in tests/seed; production starts with no sprints.
- RLS deny-by-default verified; all DB access server-only.
- Typecheck, lint, Vitest, build, extended Playwright `check:ui`, axe audit, and
  verifier/reviewer/ui-inspector gates pass; evidence in `runs/m2-*.md`.

## Scope (M1 — Completed)

- Public, read-only schedule site: who presents which topic on which weekday.
- Routes: `/`, `/archive`, `/archive/[sprintId]`, hidden `/preview/[state]`, `not-found`.
- Topic detail: native `<dialog>` bottom sheet/panel.
- Design front: Timetable grid — light/dark mode, scroll reveals, card hover lift,
  compact layout, scroll restoration.
- Demo data: fixed "now" = Tue 2026-03-31, Africa/Lagos; 3 sprints, 20 presenters,
  30 topics per sprint across 8 disciplines.

## Scope (M2 — In Progress)

- Supabase + Drizzle schema/RLS; auth/rate limiting; admin shell; settings; roster;
  sprint CRUD/date range; public pages switch from fixtures to DB; retire `/preview/*`.
- M2 schema includes: `site_settings`, `presenters`, `sprints`, `sprint_dates`,
  `topics`, `slots` (with archive snapshot columns), `draw_drafts`, `audit_log`,
  `admin_login_attempts`.

## Out of scope (M2)

- M3: topic bank UI, copy-from-past UI, DeepSeek generation/review, Stage 1/2 draws,
  previews/reruns/accepts, manual overrides + audit logging.
- M4: publish/unpublish behavior, Current/Up next reveal logic, completion/undo,
  auto-archive, reopen archive, lifecycle removal effects.
- M5: deployment hardening, runbook, final audits.

## Stack and conventions

- Next.js 16.5.3 App Router (`src/`), React 19.3.1, TypeScript, Tailwind CSS 4.3.3
  via `@tailwindcss/turbopack`, ESLint 10 + `eslint-config-next`, Vitest 5.1.2.
- `cacheComponents: true` and `partialPrefetching: true`; routes are static or
  partial-prerender. M2 adds server actions and server components with DB access.
- Path alias `@/*` → `src/*`. No `any`; exhaustive `never` checks on unions.
- Fonts via `next/font/google`: Anton (display), Archivo (body/UI), IBM Plex Mono
  (labels, dates, annotations, statuses).
- All user-visible copy lives in `src/content/copy.ts`; all date formatting uses
  `Intl` in `src/lib/schedule.ts`.
- Drizzle ORM + SQL migrations in repo; dev/test seed script; production starts
  empty.

## Gate 0 Artifacts (M2 Launch)

The following Gate 0 records are now the single source of truth for M2–M4
decisions (all locked):

- **Use-case diagram + register (source of truth):** `docs/use-cases/class-presentation-scheduler.drawio`
  + `docs/use-cases/register.md` — 25 UC-IDs (`UC-CPS-01`…`UC-CPS-25`), traceable to
  `scripts/check-ui.cjs` and `src/lib/*.test.ts`; historical prose baseline in
  `runs/m2-gate0-usecase.md` (reconciled with ADR-016).
- **Diagram baseline (draw.io XML):** `docs/diagrams/c4-l1-context.drawio` (L1),
  `docs/diagrams/c4-l2-container.drawio` (L2), `docs/diagrams/domain-model.drawio`
  (9 tables: `site_settings`, `presenters`, `sprints`, `sprint_dates`, `topics`,
  `slots`, `draw_drafts`, `audit_log`, `admin_login_attempts`; RLS deny-by-default,
  UUID PKs, archive snapshot columns on `slots`), and
  `docs/diagrams/sequence-critical.drawio` — finite critical sequence list:
  S1 owner login & rate limit; S2 Stage 1 accept → publish topics before dates
  (ADR-016); S3 date edit → Stage 2 → timed timetable; S4 complete slots → archive
  snapshots.
- **ADRs:** `runs/m2-gate0-ADRs.md` — 15 locked architecture decisions covering:
  scrypt auth (ADR-001), snake_case + UUID schema (ADR-002), RLS deny-by-default
  (ADR-003), two-stage draw workflow (ADR-004), archive snapshots (ADR-005), date
  edit invalidation (ADR-007), cache tags (ADR-008), production starts empty (ADR-009),
  supporting tables (ADR-010), sprint_dates table (ADR-012), DeepSeek flow (ADR-013),
  unpublish→draft (ADR-014), Current/Up next selection (ADR-015).

## Milestone Roadmap (M2–M5)

| Milestone | Scope | Exit Criteria |
| :--- | :--- | :--- |
| **M2 — Real data + owner admin foundation** | Supabase + Drizzle schema/RLS; auth/rate limiting; admin shell; settings; roster; sprint CRUD/date range; public pages switch from fixtures to DB; retire `/preview/*` | Public site serves DB data with empty state; owner configures settings/roster, manages sprints/dates/removal/restore; auth/RLS/domain tests pass; checks + gates pass |
| **M3 — Topic bank + two-stage draws** | Per-sprint topic bank (manual, copy with merge/replace, edit/remove), DeepSeek draft→review→save, Stage 1/2 draw previews/reruns/accepts, manual overrides with validation + audit log | Owner goes empty draft → bank → accepted Stage 1 pairs → editable dates → accepted Stage 2 schedule; draw/validation/override rules tested |
| **M4 — Publish, completion, archive lifecycle** | Publish/unpublish gate, Current/Up next live timezone/reveal window, manual completion/undo, auto-archive, reopen archive, soft remove/restore, frozen archive snapshots, cache invalidation | Full lifecycle end-to-end on real data incl. reopen/undo and archive immutability; public pages revalidate; tests + gates pass |
| **M5 — Hardening + launch** | Security review (RLS/auth/rate limit/secrets), a11y/perf audits with real data, real-device pass, error/loading polish, backups/restore runbook, Vercel + Supabase setup, monitoring, final docs, dev-tooling decision | Production live; runbook written; verifier/reviewer/ui-inspector clean; no demo fixtures in production |

## M2 Implementation Plan — Real data + owner admin foundation

### 4.1 Goal & exit criteria

(See detailed plan in Gate 0 ADRs and plan file §4.1–4.9.)

### 4.2 Proposed schema (M2 migration)

(See `runs/m2-gate0-erd.md` for locked shape. Approved tables: `site_settings`,
`presenters`, `sprints`, `sprint_dates`, `topics`, `slots`, `draw_drafts`, `audit_log`,
`admin_login_attempts`.)

### 4.3 Auth & security implementation

(See `runs/m2-gate0-ADRs.md` ADR-001, ADR-002, ADR-003. Hash script, login/
logout, session sign/verify, DB rate limiter, `/admin` guard.)

### 4.4 Routes & UI work

(See Gate 0 ADRs and §4.4: Public keep Timetable grid; DB-backed server queries;
remove `/preview/*`; admin routes `/admin/login`, `/admin`, `/admin/sprints/[id]`,
`/admin/roster`, `/admin/settings`; simple workspace layout with forms, lists,
confirmation dialogs.)

### 4.5 Data access & caching

(See Gate 0 ADRs ADR-008: cache tags on public reads; admin mutations invalidate
affected tags. Server-only data modules: `getSiteSettings`, `getPublicSchedule`,
`getArchivedSprints`, `getArchivedSprint`.)

### 4.6 Work packages (implementation order)

1. **Gate 0 SDD artifacts** — Already complete: use-case model, ERD, ADRs all
   locked in `runs/`. These are the design deliverables for Gate 0.

2. **Supabase + Drizzle setup** — Project/env wiring, `drizzle.config`, initial
   migration for full schema + RLS, dev seed script, package scripts. Start here:
   install `@supabase/ssr`, create `supabase/client.ts` (server-only), set
   `DATABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` env vars. Write initial migration
   creating all 9 tables with RLS policies.

3. **Auth core** — CLI/script hashing passphrase via Node `crypto.scrypt` → prints
   `ADMIN_PASSPHRASE_HASH`; never logs secrets. Login server action: timing-safe
   verify; 5 failures / 15 min / IP via DB `admin_login_attempts` counter; generic
   error; lockout message. Session: signed HMAC-SHA256 token with
   `ADMIN_SESSION_SECRET` (iat/exp 12h + nonce); cookie HttpOnly, SameSite=Lax,
   Secure in production; verify in admin layout and every server action; logout
   clears cookie. Tests for expiry/tampering/rate limit/timing safety.

4. **Admin shell + settings + roster** — Shared admin layout/nav, settings form/validation,
   roster CRUD with removal guards, confirmations. Admin pages: `/admin/login`,
   `/admin` (sprints list), `/admin/roster` (presenters CRUD), `/admin/settings`
   (course title, timezone, active weekdays, reveal lead days).

5. **Sprint shell & dates** — Sprint create/edit/name/date range, active-weekday
   generation, editable date list (via `sprint_dates` table), draft hard delete,
   published/archived soft remove/restore hooks. Sprint workspace: overview + dates
   (start/end, generated active-weekday list editable, validation), status draft.

6. **Public switchover** — DB-backed home/archive/detail, empty states, remove
   `/preview/*`, metadata/robots, frozen archive read path (read snapshot columns
   from `slots`), cache invalidation from admin actions.

7. **Verification & evidence** — Unit + DB/RLS integration tests, Playwright admin/
   public checks, axe both themes, screenshots, `runs/m2-*.md`; verifier GREEN,
   reviewer NO BLOCKERS, ui-inspector CLEAN.

### 4.7 Testing & verification

- **Vitest unit:** scrypt/session helpers (expiry, signature), rate-limit logic,
  settings validation, timezone/weekday date generation (cross-year), removal
  guard predicates, current/up-next selection helpers.
- **DB integration (local Supabase/Postgres):** migrations apply/reset, unique
  constraints, RLS denies anon, soft remove/restore, draft cascade delete, archive
  snapshot immutability.
- **Playwright `check:ui`:** retain public checks; add admin login/lockout, settings
  edit reflected publicly, roster CRUD + guard, sprint create/date editing/delete/restore,
  empty-state onboarding, unauthorized `/admin` redirect, noindex at 375/1440.
- **Audit:** axe/layout on admin screens both themes 320–1440; verifier/reviewer/ui-inspector
  gates; evidence + screenshots.

### 4.8 Out of scope for M2

(See roadmap table above. M2 creates the schema columns/tables these need but
only builds UI/actions listed in §4.6.)

### 4.9 Open implementation details (locked in Gate 0 ADRs)

All technical defaults are now locked per ADRs (§4.9 of original plan, now
ADR-010/ADR-012 section):

- **Sprint name:** editable free text, defaulting to the next "Sprint N" suggestion.
- **Date storage:** `sprint_dates` table (not JSON on `sprints`) with unique date
  per sprint.
- **Archive snapshots:** snapshot columns stored on `slots` and populated at archive
  time; no separate snapshot table; archive reads snapshots only.
- **Supporting tables:** `audit_log` and `admin_login_attempts` locked as named/above.
- **Caching:** Next 16 cache tags on public read functions; admin mutations invalidate
  affected tags after successful commits. Exact API calls checked against local Next
  16 `cacheComponents` docs during Gate 0 — implementation verification, not a
  product decision.
- **DeepSeek:** prompt template generated from sprint context + optional guidance;
  discipline balance is round-robin across the 8 disciplines then shuffled; model
  from `DEEPSEEK_MODEL` (default `deepseek-chat`).
- **`check:ui`:** keep a single script; extract helper modules only if it becomes
  unwieldy.

Gate 0 work is complete: use-case model, ERD/domain model, and ADRs all produced
and locked. Next: start work package 2, **Supabase + Drizzle setup**.