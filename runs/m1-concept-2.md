# Concept 02 — Timetable Grid + Load Motion — Evidence

> **Superseded historical record.** This evidence covers a retired M1 exploration concept whose routes and files were removed when the Timetable grid (Concept 02) was promoted to the site root and locked as the final design. See `runs/m1-final-timetable.md` for the current evidence and verdicts.

- **Date:** 2026-12-24
- **Project root:** `/home/honour/class-presentation-scheduler`
- **Preview:** Concept 02 at `http://localhost:3100/concept-2`; Concept 01 remains at `/`
- **Plan:** `PLAN.md` (Concept 02 addendum)
- **VCS note:** not a git repository; scope is the Concept 02 file set below.

## Requests addressed

1. Add a second concept with a different theme and direction that makes explicit use of
   grid concepts in web design, makes the page less bland, and adds concise explanatory
   information about the different parts of the site.
2. Animate the site on load: the hero displays separately, and presenters and dates
   appear as the page loads.

## Scope (all new unless noted)

| Area | Files |
| :--- | :--- |
| Routes | `src/app/concept-2/layout.tsx`, `page.tsx`, `not-found.tsx`, `archive/page.tsx`, `archive/[sprintId]/page.tsx`, `preview/[state]/page.tsx` |
| Styles | `src/app/concept-2/concept-2.css` (scoped `c2-` tokens, grid, components, dialog, load choreography) |
| Components | `src/components/concept-2/c2-chrome.tsx`, `c2-home.tsx`, `c2-spotlight.tsx`, `c2-timetable.tsx`, `c2-archive.tsx`, `c2-sheet-provider.tsx`, `c2-slot-button.tsx` |
| Copy | `src/content/copy-c2.ts` |
| Checks | `scripts/check-ui-c2.cjs`, `package.json` (`check:ui:c2`) |
| Docs | `README.md`, `AGENTS.md`, `PLAN.md` |

Concept 01 source components, routes, and `globals.css` are unchanged. Concept 02 reuses
the demo fixtures, schedule helpers, and types from `src/data/demo.ts`, `src/lib/schedule.ts`,
and `src/types/schedule.ts`.

## Design direction

- **Theme:** cool paper `#f2f1ec`, panel `#faf9f5`, ink `#121310`, muted ink `#55574f`
  (6.49:1 on paper), structural lines `#828479` (3.36:1), cobalt `#1b36d8` for structure
  and links (7.24:1 on paper, 7.77:1 inverse), signal orange `#ff5c1c` reserved for
  Today/now and the preview signal strip (6.04:1 with ink text). Sharp corners; only
  dots/rings use full radius.
- **Typography:** Anton (hero sprint name, section titles, huge day numerals), Archivo
  (body/UI), IBM Plex Mono (labels, dates, annotations, statuses); 1.25 type scale in
  `rem` tokens, smallest text 14px, body 16px.
- **Grid concept:** visible 4 / 8 / 12-column guides and numbered ruler on every page,
  `.c2-grid` layout, hard 1.5–2px rules, ledger-style timetable/table header rows,
  modular legend cells, a 12-cell reveal divider, stamp card, index-card dialog, footer
  colophon ("Laid out on a 4 / 8 / 12 column grid").
- **Explanatory copy (concise):** masthead tagline ("Who presents what, when. Tap any talk
  for its brief."); four-cell "Read the grid" legend (Done, Today, Upcoming, Topic brief);
  one sentence for the current sprint ticks, This sprint, and the Up next reveal rule; a
  sheet hint line; archive/detail/empty notes; footer colophon.
- **Routes:** `/concept-2`, `/concept-2/archive`, `/concept-2/archive/sprint-1`,
  `/concept-2/preview/{midterm,complete,empty,archive-empty}`, nested 404. Footer links
  cross to Concept 01 (`/`).
- **Topic brief:** own native `<dialog>` provider (`C2SheetProvider`), full-bleed bottom
  sheet under 1024px with square grip and swipe-down, centered 480px card with 2px ink
  border and 12px offset cobalt shadow at `lg+`; close button, backdrop, Escape, swipe,
  focus trap/return, scroll lock and restore, Presented state.

## Load motion

- **Choreography (CSS-only, base styles visible, no JS required):**
  - Masthead, strip, preview banner, ruler numbers (staggered 18ms) and guide grid fade
    in over 200–250ms.
  - Hero displays separately: kicker rises (60ms), "Sprint 2" rises in (110ms), date range
    rises (240ms), progress panel rises (280ms) with 30 ticks scaling in one by one
    (380ms + 12ms each) and the count popping in.
  - Blue spotlight rises (420ms) and its date rail, day numeral, title, presenter block,
    action, and note enter in sequence (500–740ms).
  - Legend heading and four cells enter staggered (560ms + 55ms each).
  - Section headers (560/600ms), week headers (600ms + 44ms per week), and rows
    (640ms + 14ms per row) reveal in a cascade; within each row the date rail is first
    (+30ms), then title (+70ms), presenter/meta (+130ms), and status (+170ms).
  - Archive list rows stagger (260ms + 70ms each); archive detail rows start at 380ms;
    empty/404 blocks stagger in four steps; topic brief contents stagger inside the
    220ms sheet entrance.
- **Timing:** every entrance uses 200–250ms ease-out
  (`cubic-bezier(0.22, 1, 0.36, 1)`); the full home cascade ends at ~1.4s
  (measured max animation end 1416ms; 381 animations; paused-frame scrub confirmed
  hero opacity 0.81 at 180ms while later elements are still hidden, spotlight at
  560ms, first row at 760ms, all complete by 980ms for row 1 and 1300ms overall).
- **Reduced motion:** `@media (prefers-reduced-motion: reduce)` sets `animation: none`
  and `transition: none` for all `.c2-root` descendants and disables the dialog backdrop
  animation, so the complete page is visible immediately (verified: hero/row/meta/
  spotlight/sheet animation-name `none`, opacity `1`).

## Terminology update (user request)

After the Concept 02 reviews, the user asked to rename the schedule entity from "cycle"
to "sprint" across every mockup and the repository. All visible copy, fixture names
(Sprint 1/2/3), IDs/URLs (`sprint-1/2/3`), preview labels ("Mid-sprint"), metadata, route
segment folders (`[sprintId]`), types/helpers (`Sprint`, `formatSprintRange`,
`getDemoArchivedSprints`), CSS ids/classes, tests, scripts, docs, and evidence were
renamed. Concept 02 was re-verified on the renamed tree: build 32 pages, audit 329/329,
`check:ui:c2` 38/38, Concept 01 `check:ui` 30/30.

## Local verification

| Check | Result |
| :--- | :--- |
| `npm run typecheck` | PASS |
| `npm run lint` | PASS (includes `scripts/check-ui-c2.cjs`) |
| `npm test` | PASS — 2 files, 22 tests (shared schedule/demo logic unchanged) |
| `npm run build` | PASS — Next.js 16.5.3, 22 static/partial pages including all Concept 02 routes and `/concept-2/[...rest]` (present in `app-path-routes-manifest.json` and `server/app-paths-manifest.json`) |
| `npm run check:ui` (Concept 01) | PASS — 30/30 |
| `npm run check:ui:c2` (Concept 02) | PASS — 38/38 (sheet open/close flow at 375/1440, content/aria/fonts, geometry, focus trap, Escape/backdrop/swipe, Presented state, focus/scroll restore, navigation, Up next 30 rows/no done styling, skip link, load-motion hooks + stagger, reduced motion, four preview states with banner/content/noindex, `/concept-2/archive/sprint-2` 404, unknown `/concept-2/*` catch-all 404) |
| Concept 02 Playwright + axe-core audit | PASS — 329/329 checks, 0 failures |

### Audit detail (329 checks, final build)

- 9 Concept 02 routes × 4 viewports (375×812, 768×1024, 1024×768, 1440×900): home,
  archive, sprint-1, four preview states, `/concept-2/archive/sprint-2` (404), and
  `/concept-2/not-a-real-page` (catch-all 404). Checks: expected HTTP status (404 for
  both invalid routes; a first-request streamed 200 with `noindex` is accepted as the
  documented Cache Components fallback), no horizontal overflow, tap targets ≥ 44px,
  text ≥ 14px, valid heading order with exactly one `h1`, `lang="en"`, no console/page
  errors (ignoring the browser's own 404 resource entry on the invalid URLs), Concept 02
  404 heading on both invalid routes, and axe-core clean (`wcag2a`, `wcag2aa`, `wcag21a`,
  `wcag21aa`, `wcag22aa`, `best-practice`) after all entrance animations finish.
- Sheet checks at 375, 768, 1440: keyboard open, scroll lock, aria wiring, Anton/Archivo
  fonts, content, geometry (375 full-bleed docked bottom; 768 centered 480px bottom sheet
  on the content column; 1440 centered 480px card), axe clean inside the dialog, focus
  trap, Escape + focus restore, completed row Presented state + close focus/scroll
  restore, backdrop click, 375 swipe dismiss and short-drag snap-back, no console errors.
- Motion checks: hero `c2-hero-in`, ticks `c2-tick-in`, spotlight `c2-rise`, row/date/meta
  `c2-rise-sm`, side `c2-fade`; stagger delays `0.64s`, `0.654s`; reduced-motion
  `animation-name: none` with opacity 1 for hero, row, meta, spotlight, sheet, and
  backdrop.
- HTTP smoke on the final build: `/concept-2` 200, `/concept-2/archive` 200,
  `/concept-2/archive/sprint-1` 200, `/concept-2/archive/sprint-2` 404,
  `/concept-2/not-a-real-page` 404.
- Note: Playwright full-page screenshots restart in-flight CSS animations, so the audit
  performs DOM/axe checks first and captures screenshots last after re-settling; this was
  verified to be a capture-order artifact, not a contrast defect (computed settled muted
  ink on paper is 6.49:1).

## Reviewer findings

First reviewer pass: **VERDICT: NO BLOCKERS** (0 critical, 0 major). Minor/nit findings handled:

| Finding | Severity | Disposition |
| :--- | :--- | :--- |
| `.c2-course-link`, `.c2-back-link`, `.c2-footer-link` had hover but no `:active` state | minor | Fixed: added `:active` colour rules. |
| Ad-hoc `z-index: 0/1` on guides/content outside the z-index scale | minor | Fixed: removed both; DOM order + positioning already layers content above guides. |
| `AGENTS.md` / `PLAN.md` still said tokens/copy live only in Concept 01 files | minor | Fixed: scoped those rules to Concept 01 and documented the Concept 02 exceptions. |
| Unmatched `/concept-2/*` URLs fell through to the dark Concept 01 404 | minor | Fixed: added `src/app/concept-2/[...rest]/page.tsx` calling `notFound()` so unmatched paths render the Concept 02 404 inside the Concept 02 layout. |
| Archive row `aria-label` replaced the content-derived name (hid visible date/presented summary) | minor | Fixed: removed `aria-label`; accessible name now comes from visible content (index remains decorative). |
| Inline literals `W1`, `S01`, kicker indices `00/01/02/A` outside copy; `S##` unexplained | minor | Fixed: added `C2_COPY.kickers`, `weekChip`, `slotCode`; the Upcoming legend cell now shows `S27` and explains plain rows carry slot codes. |
| Numeric displays lacked `tabular-nums` | minor | Fixed: added `font-variant-numeric: tabular-nums` to progress count, spotlight day, row day, archive index/dates/presented/mobile meta. |
| Legend `h2` (14px kicker) rendered smaller than 16px item titles | minor | Fixed: "Read the grid" is now a 20px bold Archivo heading that visibly outranks the item titles. |
| `check-ui-c2.cjs` did not cover the four preview states or nested 404 | minor | Fixed: added smoke assertions for all four preview routes (banner + state content + noindex), `/concept-2/archive/sprint-2`, and an unknown `/concept-2/*` path. |
| Unused `--c2-text-colossus` token | nit | Fixed: removed. |
| Unused `.c2-not-found` class | nit | Fixed: removed. |
| Skip-link focus on `<main>` drew a blue outline around the whole main element | nit | Fixed: `.c2-main:focus-visible { outline: none; }`. |
| Skip link retains root-layout Space Mono on Concept 02 | nit | Left as root-layout chrome; the C2 override colours and sizes it and it remains clearly visible. |
| `gridMeta(weeks, slots)` vs `thisSprintNote(slots, weeks)` argument order mismatch | nit | Fixed: both are `(weeks, slots)` now. |
| `presentedValue` and `archivedValue` duplicated | nit | Fixed: removed `archivedValue`; stamp reuses `presentedValue`. |

Second reviewer pass (after the server restart): **VERDICT: NO BLOCKERS** (0 critical, 0 major).
Follow-up findings handled:

| Finding | Severity | Disposition |
| :--- | :--- | :--- |
| Legend "Upcoming" showed a ring that no row rendered; blue "Next up" state not covered | minor | Fixed: legend now mirrors real row signals — Done (check), Today / Next (orange + blue dot pair), Upcoming (slot code S27 in the mark), Topic brief (arrow); removed unused `.c2-ring`. |
| Archive detail duplicated "30 / 30 presented" in hero top and stamp | minor | Fixed: removed the hero-top mono label. |
| Catch-all route was added after the last recorded build/checks; docs map lagging | minor | Fixed: rebuilt (22 pages, catch-all in manifests), re-ran audit 329/329 and `check:ui:c2` 38/38; added the route to AGENTS.md map, README routes/structure, and PLAN addendum. |
| `.c2-main:focus-visible { outline: none; }` was an unrecorded exception | minor | Recorded in PLAN.md risks/notes and this evidence; `<main>` is a non-interactive landmark and every control retains its focus-visible ring. |
| Unused classes `c2-hero-meta`, `c2-dot--blue`, `c2-header` | nit | Fixed: removed `c2-hero-meta` and `c2-header`; `.c2-dot--blue` now has a rule and is used by the legend's Today / Next mark. |
| `.c2-sheet-slash` decorative "/" used low-contrast line colour | nit | Fixed: now `var(--c2-muted)`. |
| Docs did not mention `concept-2/[...rest]/page.tsx` | nit | Fixed in AGENTS.md, README.md, PLAN.md. |

## ui-inspector findings

### Pass 1 (initial final-build candidate) — **VERDICT: CLEAN**

- 0 blockers; 3 P3 suggestions:
  - **P3 footer wrap (1024):** "01 — Charcoal lime" / "02 — Timetable grid" wrapped onto
    two lines. **Fixed:** widened footer concepts column (`1/5`, `5/8`, `8/11`, `11/13`)
    and set `white-space: nowrap` on footer links.
  - **P3 archive dates wrap (768):** "12 Jan – 20 Feb 2026" wrapped its year. **Fixed:**
    archive dates now `white-space: nowrap` with a tablet-specific grid
    (`2.5rem minmax(0,1fr) auto auto 2.75rem`, 12px gaps) between 640 and 1023px.
  - **P3 spotlight phone affordance (375):** "Open brief" label hidden, arrow-only.
    **Accepted:** the whole card is the button and the on-card note says "Tap the card
    for the topic brief."
- Informational: motion timing marked `needs measurement` (verified instead via computed
  animation names/durations/delays and paused-frame scrub: max end 1416ms, per-element
  200–250ms ease-out); contrast/geometry `needs axe` (axe 0 violations across routes and
  viewports).
- Rubric: IA 4 · SP/LYT 4 · GM 4 · TY/TYP 4 · FM/INT 4 · PF/PERF 3 · ACC 4 · UXW 4 · CC 4.

### Pass 2 (follow-up re-check after visual fixes) — **VERDICT: CLEAN**

- Confirmed: 1024 footer concepts links on single lines, no overflow; 768 archive
  dates on one line with no collisions; legend heading 20px/700 Archivo and all four
  marks match actual row signals at 375/768/1024/1440; archive detail duplicate label
  removed; `/concept-2/not-a-real-page` and `/concept-2/archive/sprint-2` render the same
  Concept 02 404 at 375/1440 with correct title and no overflow; home sanity pass clean
  at 375/1440.
- New P2 finding **FX-D02b**: at 768, the archive table's `DATES` header no longer sat
  over the nowrap dates cell (header and row used different `auto` columns, so the
  header auto tracks sized to header text while row auto tracks sized to row content;
  the same offset existed more subtly at 1440). **Fixed:** header and rows now share
  identical explicit column templates at 640–1023px
  (`2.5rem minmax(0,1fr) 11.25rem 11.25rem 2.75rem`, 8px gaps) and at ≥1024px
  (`3rem minmax(0,1fr) 12rem 12rem 2.75rem`, 24px gaps). Measured at 640/768/1024/1440:
  header DATES/PRESENTED and row date/presented cells share exact x/right bounds, dates
  stay on one line, no horizontal overflow. Re-checked in Pass 3 (CLEAN).
- Informational: legend documents a blue "Next up" row state not reachable in current
  demo fixtures (deliberate system documentation); one-off favicon request in an old tab
  context was not reproducible on fresh loads (icon.svg present).

### Pass 3 (alignment fix confirmation) — **VERDICT: CLEAN**

- Confirmed at 768×1024: DATES header (309–489) shares exact bounds with the nowrap
  dates cell (309–489), PRESENTED header (497–677) sits over the presented data, dates
  stay on one line, no collision or overflow (753 ≤ 768). 1440 sanity: DATES header
  812.5–1004.5 matches the cell, PRESENTED aligned, no overflow (1425 ≤ 1440).
- Final local re-run on the rebuilt tree: build PASS (22 pages), Concept 02 audit
  329/329, `npm run check:ui:c2` 38/38, `npm run check:ui` 30/30.

## Verifier verdict

- **VERDICT: GREEN** — final tree verifier run (covers Concepts 01–03 and the Sprint
  rename): typecheck PASS, 22/22 tests PASS, build PASS (32/32 pages inc.
  `/concept-2/[...rest]` and `/concept-2/archive/sprint-1`). Lint and UI/axe were N/A from
  the verifier's shell allowlist; covered by local `npm run lint` PASS, Concept 02 audit
  329/329, and `check:ui:c2` 38/38 on the renamed final build.

## Residual notes

- Concept 01 remains intentionally unchanged and un-animated; motion was added to the new
  Concept 02 direction.
- Concept 02 keeps a separate sheet provider/CSS from Concept 01 by design (concept
  isolation).
- `100vw` is used only on the below-`lg` dialog sheet so the full-bleed surface covers the
  scrollbar gutter.
- Light theme only for Concept 02; dark theme only for Concept 01.
- Motion is CSS-only load choreography; it does not replay on scroll for rows already
  animated during load.
