# Concept 03 — Planner — Evidence

> **Superseded historical record.** This evidence covers a retired M1 exploration concept whose routes and files were removed when the Timetable grid (Concept 02) was promoted to the site root and locked as the final design. See `runs/m1-final-timetable.md` for the current evidence and verdicts.

- **Date:** 2026-12-24
- **Project root:** `/home/honour/class-presentation-scheduler`
- **Preview:** Concept 03 at `http://localhost:3100/concept-3` (Concept 01 at `/`, Concept 02 at `/concept-2`)
- **Plan:** `PLAN.md` (Concept 03 addendum)
- **VCS note:** not a git repository; scope is the Concept 03 file set below.

## Request

With creative freedom, design and build a third distinct visual concept for the same
public class presentation schedule so the user can compare three directions and decide.

## Direction — Calendar-first study planner

- **Theme:** warm oat canvas `#f4f2ea`, white cards with 16px radius and soft shadows,
  deep forest `#1e5b43` for structure/actions and the Today card, marigold `#f6c453`
  for highlights, coral `#ef7559` for Today/now (ink on coral 5.31:1), muted ink
  `#59675e` (5.31:1 on canvas, 5.95:1 on white), strong line `#74867c` (3.44:1).
- **Type:** Bricolage Grotesque (display), Figtree (body/UI), DM Mono (labels/dates).
  A 1.25 modular scale in rem tokens; smallest text 14px, body 16px.
- **Paradigm (different from Concepts 01 and 02):**
  - Bento hero: white overview card (Current sprint pill, huge "Sprint 2", date range,
    96px progress ring drawing to 87%, "26 of 30 talks presented" + explanation) beside a
    forest Today card (Today pill, day 31, title, avatar + presenter, note, Open brief).
  - Five-day (Mon–Fri) sprint calendar: 6 week rows × 5 day cells; each day with a talk is
    a 44px+ button with an aria-label (weekday, day, title, presenter); completed days are
    sage with a check, today is coral with a "Today" tag, upcoming days are white with a
    marigold dot, non-slot days are dashed decorative cells. Tapping any day opens its
    brief. Legend chips ("Reading the calendar": Done / Today / Upcoming) explain it.
  - Sticky calendar rail beside the week-grouped agenda on desktop (`lg+`); talk cards
    show a date tile, title, avatar initials with a stable tint per presenter, presenter
    name, slot code (≥640px), and a status pill (Done / Today / Next up) or chevron bubble.
  - Up next sits in a sage panel with the reveal rule and plain cards in two week columns
    at `lg+` (no spotlight/completed styling).
  - Archive: rounded sprint cards with index bubble, name, date range, presented pill, arrow
    bubble; empty state; archived detail reuses the calendar rail + all-done agenda.
  - Topic brief: own native `<dialog>` (`C3SheetProvider`): full-bleed rounded-top bottom
    sheet under 1024px with drag handle and swipe-down; centered 480px rounded card with
    soft shadow at `lg+`; avatar, "Topic brief" pill, date/sprint, Presented pill, title,
    sage discipline pill, description, hint line; focus trap/return, Escape, backdrop,
    scroll lock and restore.
  - Nested 404 + `[...rest]` catch-all render the Concept 03 404; preview states use a
    marigold banner; footer links cross to Concepts 01 and 02.
- **Motion:** top bar fades; overview rises; ring stroke draws from empty to 87%;
  Today card rises; calendar day cells pop in staggered (12ms each from 260ms); week
  heads and talk cards rise staggered (talk cards 380ms + 12ms each); Up next panel and
  archive cards rise; sheet contents stagger inside the 220ms sheet entrance. Every
  entrance is 200–250ms ease-out; base styles stay visible; reduced motion sets
  `animation: none !important; transition: none !important` inside `.c3-root` and
  disables the dialog backdrop animation.

## Scope

| Area | Files |
| :--- | :--- |
| Routes | `src/app/concept-3/layout.tsx`, `page.tsx`, `not-found.tsx`, `[...rest]/page.tsx`, `archive/page.tsx`, `archive/[sprintId]/page.tsx`, `preview/[state]/page.tsx` |
| Styles | `src/app/concept-3/concept-3.css` |
| Components | `src/components/concept-3/c3-chrome.tsx`, `c3-home.tsx`, `c3-calendar.tsx`, `c3-agenda.tsx`, `c3-archive.tsx`, `c3-sheet-provider.tsx`, `c3-slot-button.tsx`, `c3-utils.ts` |
| Copy | `src/content/copy-c3.ts` |
| Checks | `scripts/check-ui-c3.cjs`, `package.json` (`check:ui:c3`) |
| Docs | `README.md`, `AGENTS.md`, `PLAN.md` |

Concepts 01 and 02 source/routes/styles are unchanged and re-verified.

## Local verification

| Check | Result |
| :--- | :--- |
| `npm run typecheck` | PASS |
| `npm run lint` | PASS (includes `scripts/check-ui-c3.cjs`) |
| `npm test` | PASS — 2 files, 22 tests (shared logic unchanged) |
| `npm run build` | PASS — Next.js 16.5.3, 32 static/partial pages across Concepts 01–03 including `/concept-3/[...rest]` |
| `npm run check:ui:c3` (Concept 03) | PASS — 43/43 (adds calendar state aria names, 320px reflow + ≥44px day targets, 320px text-spacing override) |
| `npm run check:ui:c2` (Concept 02) | PASS — 38/38 (rerun on the renamed build) |
| `npm run check:ui` (Concept 01) | PASS — 30/30 (rerun on the renamed build) |
| Concept 03 Playwright + axe-core audit | PASS — 307/307 checks, 0 failures |
| Concept 02 Playwright + axe-core audit (regression, renamed build) | PASS — 329/329 checks, 0 failures |

### Concept 03 audit detail (307 checks)

- 9 routes × 4 viewports (375×812, 768×1024, 1024×768, 1440×900): home, archive,
  sprint-1, four preview states, `/concept-3/archive/sprint-2` (404) and
  `/concept-3/not-a-real-page` (catch-all 404). Checks: expected HTTP status (404 for
  both invalid routes; first-request streamed 200 + noindex accepted as documented Cache
  Components behavior), no horizontal overflow, tap targets ≥ 44px, text ≥ 14px, heading
  order with exactly one `h1`, `lang="en"`, no console/page errors (ignoring the browser's
  own 404 entries on the invalid routes), Concept 03 404 heading, and axe-core clean
  (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`, `best-practice`) after
  animations finish.
- Sheet checks at 375, 768, 1440: keyboard open from Today card, scroll lock, aria wiring,
  Bricolage/Figtree fonts, geometry (375 full-bleed bottom; 768 centered 480px bottom
  sheet on the content column; 1440 centered 480px card), axe clean inside the dialog.
- Reduced motion: `animation-name: none` with opacity 1 for overview, day cell, talk
  card, Today card; sheet and backdrop animations off.
- `check-ui-c3.cjs` (39 checks): load-motion hooks and stagger delays; Today card opens
  brief via keyboard; content/aria/fonts (Bricolage, Figtree, DM Mono date); geometry;
  focus trap; Escape + focus restore; calendar day opens its brief; completed card shows
  Presented with focus/scroll restore; backdrop close; mobile swipe dismiss + short-drag
  snap-back; no console errors; Up next 30 plain cards with zero status pills; archive
  navigation, 30 Done cards, archive brief Presented, back links; skip link (44px forest
  fill, moves focus to main); reduced motion (load + sheet/backdrop); four preview states
  with banner/content/noindex; 404 archive sprint + unknown path with Concept 03 404.

### Issues found and fixed during verification

- The initial CSS used `.c3-root a` / `.c3-root button { color: inherit }` resets with
  higher specificity than component classes, which made `.c3-btn--solid` render ink text
  on forest (contrast 1.89:1; caught by axe). Replaced those resets with zero-specificity
  `:where(...)` selectors; `.c3-btn--solid` and `.c3-today` now resolve to white/card text
  (7.98:1) and axe is clean.
- `check-ui-c3.cjs` initially checked the font of the "Topic brief" pill (Figtree by
  design) instead of the DM Mono date line, and recorded scroll before Playwright
  re-centered the target card; both were test-script issues and are fixed.
- Bento grid-column override for the Today card (base rule after the media queries) was
  fixed so overview and Today sit side by side at ≥640px; mobile talk slot code is hidden
  below 640px to keep card meta tidy.

### Final-tree re-verification after the repository-wide Sprint rename

- Clean rebuild (`rm -rf .next && npm run build`): PASS — 32 pages, routes under
  `archive/[sprintId]` and `concept-2/archive/[sprintId]`, `concept-3/archive/[sprintId]`.
- Concept 03 audit 307/307 PASS (9 routes × 4 viewports incl. axe, sheet checks, reduced
  motion; sheet axe resolved via modal z-index token `--c3-z-modal: 1060`, because axe's
  background-stack analysis misread the bottom sheet as transparent over the forest card).
- Concept 02 audit 329/329 PASS; `check:ui:c3` 43/43, `check:ui:c2` 38/38, `check:ui`
  30/30 PASS on the final renamed build.
- Repo-wide search for "cycle" (case-insensitive, excluding `node_modules`/`.next`):
  0 matches.

## Reviewer findings

First pass: **VERDICT: 4 BLOCKERS** — all resolved and verified in the re-review.

| Finding | Severity | Disposition |
| :--- | :--- | :--- |
| Long topic words overflowed at 320px and collided with status pills at 375px; WCAG 1.4.12 spacing override overflowed at 375px | critical | Fixed: `overflow-wrap: anywhere` on hero/section/today/talk/sheet/archive/empty titles; talk cards use `"date main" / "date side"` grid areas below 400px (full-width title, status under meta) with compact 48px date tile / 10px gap / 40px chevron below 640px; Today card stacks day above title below 400px (moved from <360px after re-review); calendar card uses 12px 8px padding and 4px gaps below 360px; `.c3-upnext-aside` is width 100%/min-width 0 with wrapping meta pill. Probes at 320px across `/`, `/archive`, `/concept-2`, `/concept-3`, `/concept-3/archive`, `/concept-3/archive/sprint-1`: zero overflow, no targets <44px; 320px text-spacing override no overflow. |
| Calendar button `aria-label` omitted the visible state (Done/Today/Next) | major | Fixed: `dayAria(weekday, day, title, presenter, state)` includes exact visible labels; e.g. today reads "… Samuel Ojo. Today. Open topic brief." Committed check asserts Today/Done/upcoming names. |
| Calendar day buttons were 41.4px wide at 320px | major | Fixed: below 360px the calendar card padding/gaps shrink so day buttons measure 46.19×56px; committed check asserts 30 buttons ≥44×44 at 320px. |
| Upcoming day border and dot were below 3:1 non-text contrast and dot mismatched legend | major | Fixed: `.c3-day` border uses `--c3-line-strong` (3.44:1 on canvas / 3.86:1 on white); upcoming dot is a 2px `--c3-line-strong` outlined ring matching the legend's Upcoming marker. |
| `animation-fill-mode: both` kept final transform and blocked hover lifts on Today card and day cells | minor | Fixed: `.c3-today` and `.c3-day` use `backwards` fill mode. |
| Raw hex/shadow literals outside tokens | minor | Fixed: added `--c3-done-surface`, `--c3-done-date`, `--c3-on-forest-line`, `--c3-shadow-button`, `--c3-shadow-hover`, `--c3-shadow-today`, `--c3-shadow-sheet`; replaced literals and preview banner border. |
| Hardcoded `{percent}% complete`; misleading archive calendar note; inline percent math | minor | Fixed: `archive.completePercent`, `archive.calendarNote` in copy; `getProgressPercent(sprint)` reused in overview ring and archive detail. |
| Check script lacked 320px, target-width, aria-state, and text-spacing assertions | minor | Fixed: `check-ui-c3.cjs` now checks day aria state labels, a 320×720 context (no overflow, 30 day buttons ≥44×44), and a 320px WCAG 1.4.12 text-spacing override. |
| README said "Two visual directions" and implied every day cell is a button; PLAN lacked Concept 03 exception notes | minor | Fixed: "Three visual directions"; slot days are buttons / non-slot days decorative cells; PLAN records Concept 03's main focus-outline suppression and `100vw` sheet exception. |

Second pass (re-review after fixes): **VERDICT: NO BLOCKERS** — all four blockers verified fixed
(320px reflow/spacing, calendar day names with Done/Today/Next, ≥44px targets, upcoming
border/dot contrast, hover transforms, tokens, copy, docs, checks, Sprint rename). One
minor follow-up: at 375px "Backpressure" broke mid-word in the Today card because the
single-column Today layout only applied below 360px. **Fixed** by moving the
`.c3-today-main` single-column rule into the `max-width: 399px` block.

Terminology: per user request, every occurrence of "cycle" was renamed to "sprint" across
all three concepts and the whole repository — visible copy, fixture names (Sprint 1/2/3),
IDs and archive URLs (`/archive/sprint-1`, `/concept-2/archive/sprint-1`,
`/concept-3/archive/sprint-1`), preview labels ("Mid-sprint"), metadata, route segment
folders (`[sprintId]`), domain types/functions (`Sprint`, `SprintStatus`,
`formatSprintRange`, `getDemoArchivedSprint(s)`), CSS classes/ids (`sprint-heading`,
`.c3-sprint-name`, `.c3-sprint-range`), tests, check scripts, docs, and evidence. The
demo topic formerly titled "The Request–Response Cycle" is now "The Request–Response
Loop" so no "cycle" remains in the repo (verified: 0 matches outside `node_modules` and
`.next`).

## ui-inspector findings

### Pass 1 (interrupted across server restarts; re-verified on the Sprint-copy build)

- Findings reported:
  - **F1 (P1)** Today card title broke "Backpressure" mid-word at 375 and 768 with
    `overflow-wrap: anywhere`. **Fixed:** the Today card stacks the day numeral above the
    title at every width below desktop (`max-width: 1023px`), giving the title the full
    card width; measured at 375 (280px column) and 768 (297px column) the title is now
    two clean lines ("Rate Limits and" / "Backpressure"); at 1024 the 229px column wraps
    cleanly into three lines without mid-word breaks.
  - **F2 (P2) content/build drift** — rename Cycle → Sprint and archive URL
    `/concept-3/archive/sprint-1`. Expected: the rename was a user request; checks and
    docs were re-baselined.
  - **F3 (P3)** transient document `scrollWidth` during the 200ms sheet entrance. Not
    visible and settles clean; noted as accepted transient.
  - **F4 (P2)** claimed archive detail headings rendered in DM Mono. **Not reproducible**
    on the final build: computed styles are Bricolage Grotesque 700 for `h1` "Sprint 1"
    (95.37px), `h2` "This sprint" (61.04px) and `.c3-card-title` (20px).
  - **F5 (P3)** Next.js preload warnings for unused root-layout fonts on Concept 03.
    Informational only; no console errors on valid routes.
- Positives verified: no overflow on settled routes at 375/768/1024/1440, sticky rail,
  dialogs/sheets, preview states, empty states, 404, footer, reduced motion, and renamed
  copy.

### Pass 2 (fresh inspector on the final build) — **VERDICT: CLEAN**

- 0 P0/P1/P2 findings. Verified all routes at 1440/1024/768/375: no horizontal
  overflow, no clipping, progress math consistent (26/30→87%, 12/30→40%, 30/30→100%),
  sticky rail, two-column Up next at lg, correct 404s and preview banners, dialog card /
  bottom sheet, Presented pill, reduced motion, and the Sprint rename everywhere
  ("Sprint 2", "Sprint calendar", "Past sprints", "Current sprint", "Sprint complete",
  "Up next · Sprint 3").
- `PF-PERF` P3 informational: Next.js reports preloaded-unused font/CSS chunk warnings on
  two routes (root-layout fonts preloaded on Concept 03 routes). No console errors; not
  blocking and left as-is.
- Rubric: IA 4 · SP/LYT 4 · GM 4 · TY/TYP 4 · FM/INT 4 · PF/PERF 3 (preload noise only) ·
  ACC verified via axe · UXW 4 · CC 4.

## Verifier verdict

- **VERDICT: GREEN** (final tree, 2026-12-24).
  - typecheck — PASS (`tsc --noEmit`, 0 diagnostics).
  - tests — PASS (`vitest run`: 2 files, 22 tests).
  - build — PASS (`next build`: 32/32 static pages incl. `/archive/[sprintId]` +
    `/archive/sprint-1`, `/concept-2/[...rest]`, `/concept-3/[...rest]`, Concept 02/03
    archive detail routes with `sprint-1`; Cache Components + Partial Prefetching).
  - lint / UI-axe — N/A from the verifier's shell allowlist (only typecheck/build/test are
    permitted); covered by local `npm run lint` PASS and the audits/checks recorded above.
- Final-tree local checks after the repository-wide Sprint rename (clean rebuild): Concept
  03 audit 307/307, Concept 02 audit 329/329, `check:ui:c3` 43/43, `check:ui:c2` 38/38,
  `check:ui` 30/30; repo-wide search for the old term outside `node_modules`/`.next`
  returns only the prose notes in the evidence files that document the rename.

## Residual notes

- Concept 03 is a third complete public mock (home, archive, archive detail, four preview
  states, 404, topic brief) using the same demo fixtures; no data/auth/admin changes.
- Concepts 01 and 02 are intentionally unchanged apart from docs and package scripts.
- Concept 03 keeps its own scoped CSS/provider by design; `<main>` focus outline is
  suppressed after the skip link (same accepted pattern as Concept 01).
- `100vw` is used only on the below-`lg` dialog sheet to cover the scrollbar gutter.
- Legend/calendar state "Next up" on a future day (blue/forest pill or day) is documented
  but not reachable in current demo fixtures (next slot is always today).
