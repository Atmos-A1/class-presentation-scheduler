# M5 Admin UI Overhaul — Gate Evidence (2026-12-25)

## Scope
Admin shell + all 9 sections (Dashboard, Sprints, Settings, Roster, Topic bank, Stage 1, Sprint dates, Stage 2, Lifecycle) + login, light/dark, 320–1440px. Public home/archive unchanged.

## Root causes fixed
- Every admin CSS class used by admin pages was missing from `timetable.css` → admin rendered as unstyled HTML.
- Public chrome's `.c2-ruler` + `.c2-guides` overlay rendered on admin pages → vertical lines through content. `C2Main` now takes `variant="admin"` (no ruler/guides); public keeps both.
- Nav was a raw row of outline buttons with no active state; logout sat inline.
- Live "white/error pages" were caused by `next build` running while `next start` was serving (`.next` replaced under the live server). Preview server must be restarted after any build.

## Gate loop
| Gate | Round 1 | Fixes | Round 2 |
|---|---|---|---|
| ui-inspector | `VERDICT: 2 BLOCKERS` (roster unlabeled input; `/favicon.ico` 404; weekday pills stacked full-width minor) | label+id on roster input; `public/favicon.ico`; `.c2-form-checks` row + fieldset legend; also live-region roles | `VERDICT: CLEAN` (all routes × 320/1440 × light/dark: no overflow, 0 guides, active nav matches, no unlabeled inputs, 0 console errors) |
| reviewer | `VERDICT: 6 BLOCKERS` (gotoPublicUntil SWR retry; rate-limit pre-flight full-table delete; roster label; try/catch/finally on admin loads/handlers; confirmations for draft Delete / Reopen / Undo completion; dashboard hardcoded copy) + minors | all 6 fixed (deadline SWR loop, scoped key delete, label, try/catch/finally everywhere + error-not-empty states, ConfirmButton with danger + Cancel focus/Escape, copy moved); minors: `.c2-btn--secondary`/`--danger`, role=alert/status, Link, robots noindex + check-ui assert, login copy, pills, favicon, rename result handling, 320px admin checks | `VERDICT: NO BLOCKERS` (5 minor observations: confirm focus restore/Escape/aria duplication, 3 empty-state `!error` guards, settings load-failure form guard, 320px wait-for-ready, date input clear-on-success — all fixed after round 2) |
| verifier | subagent blocked: harness denied `shell` before any command (`permission.rejected`) | — | parent ran directly: typecheck PASS, lint 0 errors/0 warnings, tests 46/46 (5 files), build PASS (17 routes) |

## Final checks (fresh build, server restarted)
- `npm run typecheck` — PASS
- `npm run lint` — 0 errors, 0 warnings
- `npm test` — 46/46 PASS
- `npm run build` — PASS
- `npm run check:ui` — **55/55 PASS** (adds per-route active-nav + 0 guides + robots noindex, admin 320px reflow, confirm steps for Delete/Reopen/Undo)
- `verify-pages.cjs` — all 9 admin routes render, 9 nav links, overflow 0, 0 console/HTTP errors
- Screenshots: `runs/ui-audit/before/` and `runs/ui-audit/after/` (12 routes × light/dark), contact sheet `runs/ui-audit/index.html`; DB is empty except `site_settings` (course title `Intermediate Software Engineering`).

## Accepted minor debt (not blocking)
- Roster Rename still uses `window.prompt` (now result-checked; busy reset in finally).
- Admin page h1s/labels outside the dashboard remain hardcoded (pre-existing); action validation strings in `src/actions/*` remain outside `copy.ts`.
- Login error announced via `role="alert"`; no programmatic focus move.

## Deployment
Not started. Waiting for owner verification of the live preview at http://localhost:3100.

## Follow-up targeted cleanup (public chrome)
- Removed `.c2-ruler`, `.c2-guides`, `.c2-shell`, `.c2-content` components (C2Ruler/C2Guides) and all CSS; removed `--c2-guide` tokens, ruler/guide animations, the decorative `c2-grid-divider` component, and the vertical stripe `linear-gradient` backgrounds inside spotlight/complete cards.
- Removed footer Colophon column (`colophonLabel`, `colophon`, `timezoneNote`) and its copy keys + `.c2-footer-text` style; footer now has course title + Index only (rebalanced columns).
- Updated `AGENTS.md` design-front/project-map wording.
- Verified light/dark × 320/768/1280 on `/` and `/archive`: 0 ruler/guide nodes, 0 overflow, no Colophon/Laid out/West Africa text; all admin pages unchanged and green.
- Gates re-run: typecheck PASS, lint 0/0, tests 46/46, build PASS, `check:ui` **56/56 PASS** (adds public no-guides/ruler/colophon assertion).
