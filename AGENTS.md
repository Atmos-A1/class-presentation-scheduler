# Project agent notes

Delta on top of the global `~/.config/opencode/AGENTS.md`. This is a public web UI project.

## Product profile

- **Class Presentation Scheduler**: public, read-only, phone-first schedule of who presents which topic on which weekday, plus a private owner admin.
- **Current state (M5)**: public `/`, `/archive`, `/archive/[sprintId]` read Supabase via `buildPublicSchedule()` (production starts empty per ADR-009; no demo fixtures in app code). Admin at `/admin/*` is protected by HMAC-signed cookies (`proxy.ts` + `requireAdmin()`), DB rate limiting, settings/roster/sprints/dates/topics, Stage 1/2 draws, and gated publish/archive/reopen lifecycle.
- **Design front (locked):** Timetable grid — light paper + dark mode, cobalt/orange, Anton/Archivo/IBM Plex Mono, clean container layout (no page grid guide lines, column ruler, or Colophon block), compact card-style timetable. The earlier Charcoal lime and Planner concepts are retired.
- **Stack**: Next.js 16.5.3 App Router (`src/`), React 19.3.1, TypeScript, Tailwind CSS 4.3.3, Vitest 5.1.2, Drizzle ORM + `postgres`, Supabase Postgres. `cacheComponents: true` in `next.config.ts`.

## Commands

- `npm run dev` — dev server at http://localhost:3000
- `npm run build` — production build (Next.js 16 with Cache Components)
- `npm run start -- -p 3100` — serve the production build at http://localhost:3100 (preview URL for UI/axe checks)
- `npm run lint` — ESLint
- `npm run typecheck` — `tsc --noEmit`
- `npm test` — Vitest unit tests only (does not run `npm run build`)
- `npm run check:ui` — Playwright end-to-end check against the DB-backed built preview at http://localhost:3100 (or `PREVIEW_URL`): auth/redirects/rate limit, settings/cache invalidation, roster, sprint CRUD, dates, topic bank, Stage 1/2 draws, ADR-007 date invalidation, publish/complete/undo/archive/reopen/unpublish/delete, archive snapshots, public pages/dialog, empty state, 404s, 320px reflow; creates uniquely named E2E rows and cleans them up in `finally`; uses the globally installed Playwright fallback or `PLAYWRIGHT_MODULE`

## Project map

- `src/app/layout.tsx` — root layout: Anton/Archivo/IBM Plex Mono, metadata, `C2SheetProvider`, `C2ScrollReveal`, `C2ScrollRestoration`, pre-paint theme + reveal boot script
- `src/app/globals.css` — Tailwind import only
- `src/app/timetable.css` — all visual tokens and scoped `.c2-*` rules: light/dark themes, cards, hover lift, scroll reveal, theme transition, sheet, load motion
- `src/app/page.tsx`, `src/app/archive/page.tsx`, `src/app/archive/[sprintId]/page.tsx` — public DB-backed routes (Suspense around cached reads; archive detail `notFound()`)
- `src/app/layout.tsx`, `src/app/not-found.tsx` — shared shell, dynamic DB course title/metadata, shared 404
- `src/app/admin/*` — owner admin: `login`, dashboard (`/admin`), `settings`, `roster`, `topics`, `sprints` (+ `new`), `sprint-dates`, `stage-1`, `stage-2`, `sprint-lifecycle`, `usage`
- `src/proxy.ts` — Next 16 proxy: verifies/refreshes signed `c2_session` cookie for `/admin*`
- `src/actions/*.ts` — server actions (`auth`, `settings`, `roster`, `topics`, `sprints`); every export guarded by `requireAdmin()` and writes `audit_log` + invalidates the public cache tag
- `src/db/schema.ts`, `src/db/index.ts` — Drizzle schema (12 tables incl. `topic_generation_state`, `usage_events`, `usage_daily`) and null-safe `db` client
- `src/lib/` — `session.ts` (Web Crypto HMAC token), `require-admin.ts`, `audit.ts`, `public-schedule.ts` (`use cache`, `PUBLIC_SCHEDULE_TAG`), `m3-rules.ts` (draw/gate/archive/lifecycle/roster/date-edit + no-back-to-back rules), `settings.ts`, `schedule.ts`, `topic-planning.ts`/`topic-generation.ts`/`topic-dedupe.ts` (70/15/15 DeepSeek topic mix, strict JSON, dedupe), `usage.ts` (anonymous counts)
- `src/components/timetable/` — `c2-chrome.tsx` (`C2Page`/`C2Main` with per-route `idPrefix` skip link + main id), `c2-home.tsx`, `c2-spotlight.tsx`, `c2-timetable.tsx`, `c2-archive.tsx`, `c2-sheet-provider.tsx`, `c2-slot-button.tsx`, `c2-theme-toggle.tsx`, `c2-scroll-reveal.tsx`, `c2-scroll-restoration.tsx`
- `src/components/admin/admin-nav.tsx` — admin section links + logout form
- `src/components/icons.tsx` — stroke icons including Moon/Sun
- `src/content/copy.ts` — all user-visible copy and metadata
- `src/data/demo.ts` — demo fixtures used only by unit tests/seed references; never imported by app routes
- `src/types/schedule.ts` — shared public schedule domain types
- `scripts/check-ui.cjs` — Playwright DB-backed E2E check (`npm run check:ui`)
- `PLAN.md`, `runs/` — plan, Gate 0 ADRs, milestone decisions, evidence/verdicts, runbook; `runs/m2-progress-summary.md` tracks current status

## Project rules

- Tokens and styles live in `src/app/timetable.css` with the `c2-` prefix. Use semantic tokens (`--c2-paper`, `--c2-panel`, `--c2-ink`, `--c2-muted`, `--c2-blue`, `--c2-blue-ink`, `--c2-on-blue`, `--c2-orange`, `--c2-on-orange`, `--c2-ink-block`, `--c2-on-ink-block`, `--c2-card-border`, `--c2-shadow-*`, `--c2-focus`) — no raw hex in components; every color must work in both `data-theme="light"` and `data-theme="dark"`.
- All user-visible copy lives in `src/content/copy.ts`; include `aria-label` strings there. Theme active icon/label/accessible name is CSS-driven from `html[data-theme]`; don't reintroduce hydration-state flashes.
- Schedule entity terminology is **Sprint** everywhere (copy, IDs/URLs, types, functions, CSS ids/classes, tests, scripts, docs, evidence); never use the old term.
- Motion: above-fold load choreography stays on wrappers so hover transforms on cards/buttons/spotlight aren't overridden; below-fold blocks use `data-c2-reveal` + `C2ScrollReveal` only. `prefers-reduced-motion` disables animations, transitions, reveals, and hover lifts; no-JS stays visible because hiding requires `html.c2-reveal-ready`.
- Next.js may keep up to three visited routes mounted but `display: none` after client navigation; scope checks/scripts to the visible page. Each route passes a unique `idPrefix` to `C2Page` for its skip-link/main IDs, and sections use `aria-label` rather than shared IDs (React `useId` also collides across cached server route trees).
- Scroll restoration keys are `c2-scroll:<pathname><search>` in `sessionStorage`; preserve the non-zero click guard and ignore router scroll resets during route exit.
- Dates use `Intl` helpers in `src/lib/schedule.ts`; "today" is resolved in the configured site timezone via `getTodayInTimeZone`.
- Public reads go through `buildPublicSchedule()` (`"use cache"`, `cacheLife("minutes")`, tag `public-schedule`); every admin mutation requires `requireAdmin()` and calls `updateTag(PUBLIC_SCHEDULE_TAG)` (ADR-008).
- Archived sprints are read-only and snapshot columns are written atomically on archive; archive reads never join live presenter/topic rows. Date edits clear Stage 2 acceptance only (ADR-007).
- No demo fixtures or preview banners in production UI; `DEMO_*` data stays in tests only. Production DB intentionally starts empty (ADR-009).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
