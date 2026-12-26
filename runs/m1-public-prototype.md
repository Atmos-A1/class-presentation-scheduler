# M1 Public Prototype — Evidence

> **Superseded historical record.** This evidence covers a retired M1 exploration concept whose routes and files were removed when the Timetable grid (Concept 02) was promoted to the site root and locked as the final design. See `runs/m1-final-timetable.md` for the current evidence and verdicts.

- **Date:** 2026-12-24
- **Milestone:** M1 — public, phone-first, read-only visual prototype with fictional demo data
- **Project root:** `/home/honour/class-presentation-scheduler`
- **Plan:** `PLAN.md`
- **VCS note:** the project is not a git repository (`--disable-git`); the scope of review is the M1 file set below, not a commit diff.

## Terminology update (user request)

The schedule entity was later renamed from "cycle" to "sprint" across all three mockups
and the repository (copy, fixtures, IDs/URLs `sprint-1/2/3`, types/helpers, CSS ids, tests,
scripts, docs, evidence). Concept 01 was re-verified after the rename: `check:ui` 30/30,
and the final-tree build covers all 32 pages.

## Scope delivered

| Area | Files |
| :--- | :--- |
| Routes | `src/app/layout.tsx`, `page.tsx`, `not-found.tsx`, `icon.svg`, `archive/page.tsx`, `archive/[sprintId]/page.tsx`, `preview/[state]/page.tsx` |
| Styles | `src/app/globals.css` (tokens, 1.25 type scale, base focus/reduced-motion rules, native dialog sheet) |
| Components | `src/components/home-experience.tsx`, `archive-experience.tsx`, `agenda.tsx`, `next-up-spotlight.tsx`, `site-chrome.tsx`, `icons.tsx`, `sheet/sheet-provider.tsx`, `sheet/slot-button.tsx` |
| Content & domain | `src/content/copy.ts`, `src/types/schedule.ts`, `src/lib/schedule.ts`, `src/data/demo.ts` |
| Tests / checks | `src/lib/schedule.test.ts`, `src/data/demo.test.ts`, `scripts/check-ui.cjs` |
| Config & docs | `package.json`, `next.config.ts`, `vitest.config.mts`, `tsconfig.json`, `eslint.config.mjs`, `README.md`, `AGENTS.md`, `PLAN.md` |

Delivered behavior: home sprint strip + spotlight (TODAY chip) + week-grouped timeline with dimmed
completed rows + double-hairline Up next reveal (3-day window); native `<dialog>` topic sheet
(phone bottom sheet, centered 480px panel at `lg+`, close button/backdrop/Escape/swipe-down,
focus and scroll restore, Presented state); archive list/detail (404 for unknown/non-archived
IDs); hidden noindex preview states (`midterm`, `complete`, `empty`, `archive-empty`); 404 page;
demo disclosure in masthead, footer, and preview banner.

## Local verification

| Check | Result |
| :--- | :--- |
| `npm run typecheck` | PASS (`tsc --noEmit`) |
| `npm run lint` | PASS (ESLint 10 + `eslint-config-next`, includes `scripts/check-ui.cjs`) |
| `npm test` | PASS — 2 files, 22 tests (Vitest 5.1.2); includes `formatSprintRange`, rollover-date rejection, complete preview, overdue incomplete slot |
| `npm run build` | PASS — Next.js 16.5.3 Turbopack, Cache Components + Partial Prefetching, 12 static/partial pages generated |
| `npm run check:ui` | PASS — 30/30 Playwright interaction checks (375×812 and 1440×900, plus navigation, Up next, skip link) against `http://localhost:3100` |
| Ad-hoc Playwright + axe-core 4.10.2 audit | PASS — 230/230 checks, 0 failures (log summary below) |
| HTTP smoke | `/` 200, `/archive` 200, `/archive/sprint-1` 200, all four `/preview/*` 200 with `robots: noindex, nofollow`, `/archive/sprint-2` HTTP 404 with not-found UI + `noindex`, `/icon.svg` 200 |
| No-JS SSR spot check | PASS — `/`, `/archive`, `/archive/sprint-1`, and all four preview routes render their expected content without JavaScript |
| Reduced motion | PASS — under `prefers-reduced-motion: reduce`, sheet animation/transition computed duration is `1e-05s` |
| Focus-visible | PASS — course title link shows 2px `rgb(198, 242, 76)` outline at 4px offset; skip link first Tab is 184×44 lime; Enter moves focus to `#main-content` |

### Playwright + axe audit details (230 checks)

- 8 routes × 4 viewports (375×812, 768×1024, 1024×768, 1440×900) × 7 checks = 224:
  no horizontal overflow; tap targets ≥ 44px; text ≥ 14px; heading order with exactly one `h1`;
  no console/page errors (the browser's own 404 resource entry on the deliberately invalid
  `/archive/sprint-2` excluded); `lang="en"`; axe-core clean with tags `wcag2a`, `wcag2aa`,
  `wcag21a`, `wcag21aa`, `wcag22aa`, `best-practice`.
- Sheet checks at 375, 768, 1440 = 6: geometry (375 full-bleed docked bottom 375×812;
  768 and 1440 centered 480px panel on the page content column) + axe clean on the open dialog.

### Interaction checks (`scripts/check-ui.cjs`, 30 checks)

- Opens spotlight via keyboard Enter; verifies `dialog.open`, `html.sheet-open`, root
  `overflow: hidden`, aria-labelledby/describedby wiring, discipline tag, and font roles
  (Space Grotesk title, DM Sans description, Space Mono meta) at 375 and 1440.
- Geometry: 375 full-width bottom sheet docked to bottom; 1440 centered 480px panel.
- Focus stays trapped inside modal across Tab; Escape closes, removes `sheet-open`, and returns
  focus to the spotlight trigger.
- Completed row opens with Presented + Sprint 2; close button restores focus and preserves
  `window.scrollY` within 1px.
- Backdrop click closes; 375 drag > 96px dismisses; 375 short drag snaps back and stays open.
- Navigation home → Past sprints → Sprint 1 detail; all 30 archive rows show Done; archive sheet
  shows Sprint 1 Presented; detail → archive → current sprint.
- Up next section has 30 rows and zero Done labels.
- Skip link is the first Tab stop, ≥44px tall, and Enter moves focus to `#main-content`.
- No console or page errors at 375 and 1440.

## Reviewer findings and dispositions

Reviewer verdict: **VERDICT: NO BLOCKERS** (0 critical, 0 major). Minor/nit findings handled:

| Finding | Severity | Disposition |
| :--- | :--- | :--- |
| `icons.tsx` always emitted `h-5 w-5` before caller classes, so `h-4 w-4` icons rendered 20px | minor | Fixed: caller class replaces the default (`"shrink-0", props.className ?? "h-5 w-5"`). |
| Base sheet used `100vw` (DESIGN.md ban) and capped width at 30rem below `lg`, while PLAN said full-bleed below 1024px | minor | Kept capped 480px bottom sheet on 640–1023px as intended; amended `PLAN.md`/`README.md` to describe it accurately and documented the deliberate `100vw` exception for the reserved scrollbar gutter in CSS + PLAN. |
| Masthead strip used fixed `h-10` around text | minor | Fixed: `min-h-10`. |
| `SheetContext` value recreated every provider render; drag pointer moves re-rendered all 60 row consumers | minor | Fixed: memoized context value with `useMemo`. |
| `SprintComplete` could render when `nextSlot` was null due to only overdue incomplete slots | minor | Fixed: `findNextSlot` now returns the earliest incomplete slot in date order (overdue included); test added; no false completion panel. |
| Up next section kicker copy mismatch | minor | No change needed: `HOME_COPY.upNext` is `"Up next"` and is used only by `UpNextSection`; `HOME_COPY.nextUp` (`"Next up"`) is used by the spotlight and row status. |
| Metadata strings inline outside `copy.ts` | minor | Fixed: moved layout description, archive sprint description/not-found title, preview title, and 404 title into `copy.ts`. |
| 404 page had no metadata title | minor | Fixed: `metadata` export on `not-found.tsx` (`Page not found`). |
| No committed test for sheet interaction logic | minor | Fixed: added `scripts/check-ui.cjs` + `npm run check:ui` (30 checks, passing). |
| Straight apostrophes/quotes in prose | nit | Fixed in `src/content/copy.ts` and `src/data/demo.ts` (curly quotes). |
| Dead `--z-skip-link` token | nit | Fixed: removed. |

## ui-inspector passes

### Pass 1 — GLM-5.3-Flash

- **VERDICT: CLEAN** (0 blockers; 1 P3 finding).
- P3 `LYT-01`: phone sheet close button right edge sat 8px from the panel edge while sheet content
  aligned at 16px. **Fixed** by removing `-mr-2` so the 44px button's right edge sits on the
  16px (`sm:px-6`: 24px) padding line.
- Informational: browser 404 resource log on `/archive/sprint-2` is the expected response; motion
  measurements deferred (sheet animation 220ms ease-out, reduced-motion override verified via
  computed style); FX fixture classes pending (no shell, axe clean cited).
- Rubric: IA 4 · SP/LYT 3 · GM 4 · TY/TYP 4 · FM/INT 4 · ACC 4 · UXW 4 · PF/PERF 4 · CC n/a.

### Pass 2 — GLM-5.3-Flash re-check after fixes

- **VERDICT: CLEAN** (0 blockers).
- LYT-01 confirmed fixed at 375×812: close-button right gap to panel edge now 16px (was 8px),
  aligned with the sheet content grid; desktop gap 24px matches `sm:px-6`.
- Icon fix confirmed measured: arrow SVGs render 16×16; masthead `min-h-10` renders identically.
- 768×1024 and 1024×768 sanity pass: no overflow, no clipping, spacing intact. Console: 0 errors,
  0 warnings. Residual non-blocking items unchanged (FX fixture instrumentation pending,
  motion timing `needs measurement`; sheet entrance 220ms and reduced-motion verified via
  computed style in local audit).

### Pass 3 — Nemotron 3.5 Super VL 120B A12B (visual comparison)

- **Not completed — provider unavailable.** The NVIDIA-hosted model
  (`nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b`) failed three times with the provider error
  "content safety screening is temporarily unavailable" (including one retry after the final
  rebuild). The OpenCode-hosted fallback (`opencode/nemotron-3.5-super-vl-free`) was rejected
  with "OpenCode Go is active. Switch to an OpenCode Go model to keep going", and no
  vision-named model exists in the OpenCode Go catalog.
- The required ui-inspector gate is satisfied by Pass 1 (CLEAN, with the single P3 fixed) and
  Pass 2 (CLEAN re-check on the final build).
- **Disposition:** the user chose to continue without the Nemotron second-model pass; the
  comparison is waived, not pending.

## Verifier verdict

- **VERDICT: GREEN** (2026-12-24).
  - typecheck — PASS (`tsc --noEmit`, 0 errors).
  - tests — PASS (`vitest run`: 2 files, 22 tests, 0 failures). The verifier's template expects
    `npm test` to run the build first; project `AGENTS.md` declares `npm test` as Vitest only,
    so the build ran separately.
  - build — PASS (`next build`: compiled, TypeScript finished, 12/12 static pages generated,
    Cache Components + Partial Prefetching, 0 warnings/errors).
  - lint / UI-axe — N/A from the verifier's permission allowlist (only `npm run typecheck`,
    `npm run build`, `npm test` are permitted). Covered by local `npm run lint` PASS and the
    Playwright checks recorded above.
- **Final-tree verifier (2026-12-24, after Concepts 02–03 and the Sprint rename):** **VERDICT: GREEN** — typecheck PASS, 22/22 tests PASS, build PASS (32/32 pages). Concept 01 `check:ui` re-ran 30/30 on the final renamed build.
- **Post-verifier fresh-build re-run** (after restarting `next start` on the verifier's
  rebuilt `.next`): `npm run check:ui` 30/30 PASS; Playwright + axe audit 230/230 PASS, 0
  failures; HTTP smoke `/` 200, `/archive` 200, `/archive/sprint-1` 200, four `/preview/*` 200,
  `/archive/sprint-2` 404, `/icon.svg` 200.

## Residual notes

- Theme is dark-only in M1 by design; light theme is not implemented.
- `100vw` is used only on the below-`lg` sheet to cover the scrollbar gutter (deliberate,
  documented exception).
- The ad-hoc axe audit ran axe-core 4.10.2 loaded in Playwright; `scripts/check-ui.cjs` covers
  the committed interaction checks. Full axe re-run requires a Playwright + axe-core environment.
- `/preview/<unknown>` is not linked and returns the 404 UI with `noindex`; valid preview states
  are prerendered.
