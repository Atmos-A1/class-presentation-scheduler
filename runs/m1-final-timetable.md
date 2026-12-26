# M1 Final — Timetable Grid (locked front) — Evidence

- **Date:** 2026-12-24
- **Project root:** `/home/honour/class-presentation-scheduler`
- **Preview:** `http://localhost:3100` (`/` home, `/archive`, `/archive/sprint-1`, `/preview/*`)
- **Plan:** `PLAN.md` (Final design — Timetable grid)
- **VCS note:** not a git repository; scope is the final file set below.

## Requests addressed

1. Promote Concept 02 (Timetable grid) to the main site and lock it in as the design
   front; retire the other concepts and concept-switcher UI.
2. Add dark mode across the site with smooth theme transitions, a toggle, persistence,
   and dark-mode contrast/shadow depth for calendars, cards, labels, and controls.
3. Add IntersectionObserver scroll reveals for sections, week headers, and schedule
   cards: fade + small upward translate, stagger, reveal once, no layout shift.
4. Add a schedule-card hover "lift off the page": `translateY(-4px)`, slight scale,
   multi-layer diffuse shadow, border highlight, ~200ms ease-out, tuned for light/dark.
5. Reduce outer gutters/visible side margins and compact the date column so cards use
   more viewport width without right clipping.
6. Restore scroll position per route/view when navigating away and returning, storing
   the offset in `sessionStorage` and restoring after content mounts.

## Scope delivered

| Area | Files |
| :--- | :--- |
| Routes | `src/app/layout.tsx`, `page.tsx`, `archive/page.tsx`, `archive/[sprintId]/page.tsx`, `preview/[state]/page.tsx`, `not-found.tsx` |
| Styles | `src/app/timetable.css` (light/dark tokens, grid/ruler, cards, hover lift, reveals, theme transition, sheet, load motion); `src/app/globals.css` (Tailwind import only) |
| Components | `src/components/timetable/c2-chrome.tsx`, `c2-home.tsx`, `c2-spotlight.tsx`, `c2-timetable.tsx`, `c2-archive.tsx`, `c2-sheet-provider.tsx`, `c2-slot-button.tsx`, `c2-theme-toggle.tsx`, `c2-scroll-reveal.tsx`, `c2-scroll-restoration.tsx`; `src/components/icons.tsx` (Moon/Sun added) |
| Content & domain | `src/content/copy.ts`, `src/data/demo.ts`, `src/lib/schedule.ts`, `src/types/schedule.ts` (Sprint terminology throughout) |
| Checks | `scripts/check-ui.cjs` (single feature check); old `check-ui-c2.cjs` / `check-ui-c3.cjs` deleted; `package.json` scripts now only `check:ui` |
| Docs & evidence | `README.md`, `AGENTS.md`, `PLAN.md`, `runs/m1-final-timetable.md`; old concept evidence files annotated as superseded historical records |

Retired/deleted: `src/app/concept-2/`, `src/app/concept-3/`, `src/app/[...rest]/`,
`src/components/concept-2/`, `src/components/concept-3/`, old Concept 01 components
(`home-experience`, `archive-experience`, `agenda`, `next-up-spotlight`,
`site-chrome`, `sheet/`), `src/content/copy-c2.ts`, `src/content/copy-c3.ts`,
`scripts/check-ui-c2.cjs`, `scripts/check-ui-c3.cjs`.

## Promotion and cleanup notes

- Concept 02 routes, components, CSS, and copy were moved to the root (`/`, `/archive`,
  `/archive/[sprintId]`, `/preview/[state]`, `not-found.tsx`) with internal component
  prefixes left as `C2_*`/`.c2-*` for continuity.
- Removed "Concept 02" labels and cross-concept links. Visible copy keeps the
  "Timetable grid" identity; footer is now three columns (about, colophon, index).
- The catch-all `[...rest]` route was removed so unmatched paths are served by the
  static `/_not-found` route using root `not-found.tsx` (full HTML with boot script);
  build dropped from 13 to 12 static/partial pages.
- `/archive/sprint-2` (unknown archived sprint) calls `notFound()` inside the
  partial-prerender route. With Cache Components it may stream HTTP 200 + `noindex`
  on a cold start, then cache to 404; the checks accept either. On that streamed
  error shell the inline boot script does not execute, so `C2ThemeToggle` re-applies
  the saved/system theme on mount as a client fallback; the not-found section stays
  immediately visible because `c2-reveal-ready` is absent there.

## Design tokens and contrast

| Pair | Light | Dark |
| :--- | :--- | :--- |
| ink / paper | `#121310` / `#f2f1ec` — 16.49:1 | `#f2f1ea` / `#0d1014` — 16.84:1 |
| muted / paper | `#55574f` / `#f2f1ec` — 6.49:1 | `#a9b2ba` / `#0d1014` — 8.87:1 |
| blue-ink / paper | `#1b36d8` / `#f2f1ec` — 7.24:1 | `#93a6ff` / `#0d1014` — 8.30:1 |
| on-blue / blue | `#faf9f5` / `#1b36d8` — 7.77:1 | `#f7f6f0` / `#2f4df0` — 5.64:1 |
| on-blue / blue-deep | `#faf9f5` / `#142bab` — 10.15:1 | `#f7f6f0` / `#2740cf` — 7.13:1 |
| on-orange / orange | `#121310` / `#ff5c1c` — 6.04:1 | `#17110d` / `#ff7a45` — 7.24:1 |
| ink / panel | `#121310` / `#faf9f5` — 17.70:1 | `#f2f1ea` / `#151a20` — 15.45:1 |
| muted / panel | `#55574f` / `#faf9f5` — 6.96:1 | `#a9b2ba` / `#151a20` — 8.13:1 |
| blue-ink / orange-soft | `#1b36d8` / `#ffede4` — 7.20:1 | `#93a6ff` / `#3a2318` — 6.38:1 |
| blue-ink / blue-soft | `#1b36d8` / `#e4e7fb` — 6.67:1 | `#93a6ff` / `#1a2444` — 6.62:1 |
| on-ink-block / ink-block | `#faf9f5` / `#121310` — 17.70:1 | `#f2f1ea` / `#080a0d` — 17.50:1 |

- Additional dark tokens: line `#6b7682`, card border `#2b333d`, guide
  `rgba(242,241,234,0.10)`, focus `#93a6ff`, scrim `rgb(0 0 0 / 0.78)`, card/lift/blue
  shadows with heavier black alpha plus blue glow. Light card border `#d5d4ca`.
- Type: Anton (display), Archivo (body/UI), IBM Plex Mono (labels/dates/statuses).
- Layout tokens: gutters 1rem (mobile), 1.25rem (≥640), 2rem (≥1024); grid gap 1rem /
  1.5rem; content cap 86rem; radius 4px.

## Feature implementation

### 1. Dark mode with smooth transitions

- `:root[data-theme="dark"]` overrides all semantic tokens in `timetable.css`; semantic
  tokens (`--c2-blue-ink`, `--c2-on-blue`, `--c2-on-orange`, `--c2-ink-block`,
  `--c2-on-ink-block`, `--c2-card-border`, shadows, focus) replace former hard-coded
  blue/ink fills so every component adapts.
- Root layout inline boot script sets `data-theme` from `localStorage` (`c2-theme`) or
  `prefers-color-scheme` before first paint, then adds `c2-reveal-ready` unless
  reduced motion is requested. `html` itself uses the paper token so there is no white
  flash before body parse. With empty storage, a dark system preference boots dark
  (`data-theme="dark"`, `rgb(13, 16, 20)` paper).
- `C2ThemeToggle` (masthead, every page) reads/writes the root dataset, persists the
  choice, adds `.c2-theme-transition` for 380ms (240ms cross-fade of background, color,
  border, shadow, outline, fill, stroke on descendants), and clears its timer on rapid
  toggles/unmount. Active icon (moon/sun), visual label (Dark/Light), and accessible
  name ("Switch to dark/light theme") are CSS-driven from `[data-theme]` via
  visually-hidden label spans, so there is no hydration state flash. Under
  `prefers-reduced-motion: reduce` the toggle does not add the transition class and a
  higher-specificity reduced-motion rule keeps the cross-fade off; cleanup removes the
  class if the route changes mid-transition.
- Client fallback in `C2ThemeToggle` applies saved/system theme on mount for
  client-rendered error-shell pages where the inline script does not execute.

### 2. Scroll-reveal transitions

- `data-c2-reveal` marks section heads, the grid divider, empty states (including
  404), week headers, timetable card wrappers (`li.c2-row-item`), and archive card
  wrappers (`li.c2-archive-item`).
- Hidden-route safety: Next 16 keeps up to three visited routes mounted but
  `display: none`. Each route/view passes a unique `idPrefix` to `C2Page` for its
  skip-link/`<main>` ID (`home-main`, `archive-main`, `sprint-1-main`,
  `preview-*`, `not-found-main`), and all section regions use `aria-label` instead of
  shared heading IDs. After `/` → `/archive` → `/archive/sprint-1` → `/archive` →
  `/`, the document has zero duplicate IDs, every section label resolves on the
  visible page, and the skip link focuses the visible `<main>`.
- `C2ScrollReveal` observes `[data-c2-reveal]:not(.is-revealed)` per pathname with
  `IntersectionObserver` (`threshold: 0.08`, `rootMargin: "0px 0px -6% 0px"`), sorts
  entries entering together by top/left, sets inline `transitionDelay` up to
  `5 × 55ms`, and adds `.is-revealed` once (unobserves).
- CSS hides blocks only under `html.c2-reveal-ready` (added by boot script when motion
  is allowed): opacity 0 + `translateY(14px)` → opacity 1 + `translateY(0)` over
  260ms ease-out. Reveal transforms live on wrapper `li`s, while hover transforms live
  on inner buttons/links, so they never conflict. No-JS and reduced-motion visitors
  see all content immediately. Removed conflicting load-time animations from
  section heads, week headers, rows, archive rows, and empty-list children; kept
  above-fold load choreography on wrappers (masthead actions, spotlight section).

### 3. Card hover lift

- Timetable cards (`.c2-row`), archive rows (`.c2-archive-row`), spotlight
  (`.c2-spotlight`), and buttons (`.c2-btn`) lift on hover:
  `transform: translateY(-4px) scale(1.012)` (buttons `-2px`, spotlight/cards 1.012),
  `200ms cubic-bezier(0.22, 1, 0.36, 1)`, multi-layer shadow (`--c2-shadow-lift`,
  3 layers + 1px blue ring), and blue border highlight.
- Light hover shadow uses soft ink-tinted layers; dark hover shadow uses deep black
  layers plus the `#93a6ff` ring. Today/next rows keep their inset 4px orange/blue
  rail by combining it with the card/lift shadows. Archive rows fill cobalt, text
  flips to on-blue, arrow fills orange. Spotlight deepens to blue-deep and lifts;
  arrow fills orange on hover. Dark blue-deep is `#2740cf` (not the brighter
  `#3f5cff`) so hovered spotlight alpha text stays ≥5.6:1 (month 5.83, label 5.62,
  note 6.22).

### 4. Slimmer gutters and compact date column

- `--c2-gutter`: 1rem mobile, 1.25rem ≥640, 2rem ≥1024; `--c2-max`: 86rem. At 1440,
  cards span 1312px (x=64 to 1376) vs. the earlier capped/narrower layout.
- Timetable row grid: `2.75rem minmax(0,1fr)` mobile with 10px gap; ≥640
  `3.5rem minmax(0,1fr) 7rem` with 14px gap. Day numeral uses `--c2-text-lead` (25px)
  mobile and `--c2-text-section` (31.25px) ≥640 (previously up to 48.8px). Table head
  matches the same columns/padding. Rows are card-style panels (panel background,
  1.5px border, 4px radius, card shadow, 8px gaps).

### 5. Scroll position restoration

- `C2ScrollRestoration` (root layout) uses key `c2-scroll:<pathname><search>` in
  `sessionStorage`, sets `history.scrollRestoration = "manual"` while mounted, and
  restores saved offsets after content mounts at rAF, 80ms, and 180ms; cleanup
  cancels the pending restore frame and sets a cancelled guard so stale restores
  cannot move a newly visited route.
- Scroll saves are debounced 160ms, and flushed immediately on internal link clicks,
  `popstate`, and `pagehide`. A zero offset at click (link scrolled into view / exit
  reset) does not overwrite the last non-zero reading position; scroll events are
  ignored during exit; cleanups cancel pending timers and remove listeners so route
  keys stay isolated. Works across SPA link navigation and browser Back/Forward.

## Local verification

| Check | Result |
| :--- | :--- |
| `npm run typecheck` | PASS (`tsc --noEmit`) |
| `npm run lint` | PASS (ESLint 10 + `eslint-config-next`, includes `scripts/check-ui.cjs`) |
| `npm test` | PASS — 2 files, 22/22 tests (Vitest 5.1.2) |
| `npm run build` | PASS — Next.js 16.5.3 Turbopack, Cache Components + Partial Prefetching, 12 static/partial pages: `/`, `/_not-found`, `/archive`, `/archive/[sprintId]` (+ `/archive/sprint-1`), `/icon.svg`, `/preview/[state]` (+ `midterm`, `complete`, `empty`, `archive-empty`) |
| `npm run check:ui` | PASS — 63/63 checks on final build |
| Independent Playwright + axe-core audit | PASS — 1076/1076 checks, 0 failures |
| HTTP smoke | `/` 200, `/archive` 200, `/archive/sprint-1` 200, `/preview/*` 200 noindex, `/archive/sprint-2` 404 (or cold-streamed 200 noindex + 404 UI), `/not-a-real-page` 404 full static 404 HTML with boot script |
| Screenshots (both themes) | `/tmp/opencode/final-shots/` — home, archive, detail, preview complete/empty at 1440 top/full; rows hover; 375 top/rows/sheet/archive; light and dark (30 images) |

### `npm run check:ui` detail — 63 checks

- 375×812 and 1440×900: load choreography hooks on wrappers only (spotlight button
  and rows animation-free); reveal hidden state before scroll, revealed after scroll
  with stagger delays, opacity 1/transform 0, no height/left layout shift, all 75
  reveal blocks revealed over scroll; compact layout metrics (1440 row width 1312,
  date column 56px, day 31.25px; 375 row width 343, date column 44px, day 25px);
  hover lift transform `matrix(1.012,0,0,1.012,0,-4)`, ≥3 shadow layers, cobalt
  border highlight, 0.2s transition; spotlight keyboard open, scroll lock, aria
  content, fonts, geometry (375 full-bleed bottom; 1440 centered 480px card), focus
  trap, Escape focus restore, completed-row Presented state, close focus/scroll
  restore, backdrop close, 375 swipe dismiss/short-drag snap-back, no console errors.
- Theme: empty storage with `prefers-color-scheme: dark` boots dark with the toggle
  named "Switch to light theme"; toggle name swap, immediate `data-theme`, transition
  class, `localStorage` persistence, 0.24s computed transition, dark tokens applied
  (page `rgb(13,16,20)`, card `rgb(21,26,32)`, spotlight `rgb(47,77,240)`), dark hover
  shadow differs from light, dark row/spotlight hover transforms and colors (dark
  spotlight hover `rgb(39,64,207)`), reload persistence, toggle back to light,
  persistence across route navigation.
- Archive hover lift and arrow orange fill; scroll restoration via links (saved 1400,
  archive holds home key, returns to y=1400, `scrollRestoration=manual`) and browser
  Back (saved 1800 → restores 1800).
- Up next 30 rows/no done styling; navigation home → archive → sprint-1 → archive →
  home; archive detail 30 Done rows and brief Presented; after client navigation with
  three mounted route trees: zero duplicate IDs, zero broken section labels, active
  skip link points at the visible main; skip link after navigation focuses that main;
  fresh-page skip link first Tab (44px cobalt) targets `#home-main` and Enter focuses
  the visible main; reduced motion (no `c2-reveal-ready`, visible content,
  animations/transitions none, hover lift off, theme toggle instant with no
  transition class and 0s transition duration, sheet/backdrop animations off); no-JS
  visible; 320px reflow + WCAG text-spacing override no overflow; four preview states
  (banner, content, noindex); both 404s; Sprint copy only with no concept labels or
  concept links.

### Independent Playwright + axe-core audit (1076 checks)

- 9 routes (`/`, `/archive`, `/archive/sprint-1`, four `/preview/*`, two invalid
  paths) × 5 viewports (320×640, 375×812, 768×1024, 1024×768, 1440×900) × 2 themes
  (light, dark) = 90 page loads × 11 checks (+1 extra 404-heading check for the two
  invalid routes) = 1010 checks: expected status, theme boot + background token,
  reveals triggered, no horizontal overflow, ≥44px tap targets, ≥14px text, heading
  order with one `h1`, `lang="en"`, Sprint-only copy/no concept labels/links, no
  console errors, and axe-core clean (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`,
  `wcag22aa`, `best-practice`).
- Dialog at 375/768/1440 in both themes = 58 checks: open/lock/aria/content/fonts,
  geometry, axe clean on the open dialog, focus trap, Escape + focus restore,
  completed row Presented, close focus/scroll restore, backdrop close, 375 swipe and
  short-drag snap-back, no console errors.
- 1440 both themes = 8 checks: reveal hidden state/no layout shift, stagger + final
  visible state, compact layout metrics, hover lift/shadow/border.
- 0 axe violations across all 90 page loads and 6 dialog states; mid-audit run caught
  and fixed a client-rendered 404 dark-theme gap (boot-script fallback in theme
  toggle) and the audit's scroll-sweep was hardened to re-sweep if any reveal block
  remained hidden; final runs after the hidden-route ID and dark-hover fixes:
  1076/1076 (clean).

## Gates

### Verifier verdict — **VERDICT: GREEN**

- Final run on the final tree (after hidden-route ID, dark hover, reduced-motion, and
  restoration fixes): `npm run typecheck` PASS (no diagnostics), `npm test` PASS
  (2 files, 22/22 tests), `npm run build` PASS (12/12 static/partial pages, no
  warnings; routes `/`, `/_not-found`, `/archive`, `/archive/[sprintId]` +
  `/archive/sprint-1`, `/icon.svg`, `/preview/[state]` + four previews).
- Verifier's shell allowlist blocks lint and UI/axe; covered locally by
  `npm run lint` PASS, `npm run check:ui` 63/63, and the 1076-check Playwright + axe
  audit on the same source (preview rebuilt by verifier, served for screenshots and
  inspection).

### Reviewer findings

**Pass 1 (pre-fix tree): `VERDICT: 2 BLOCKERS`**

| Finding | Severity | Disposition |
| :--- | :--- | :--- |
| Hard-coded page/heading IDs collide across Next 16 cached hidden route DOMs (`main-content`, `sprint-heading`, etc.), risking wrong section labels and a skip link targeting a hidden main after client navigation | major | **Fixed.** Verified live that React `useId()` alone also collides across separate server-rendered route trees (`_S_3_` etc.), so `C2Page` now takes a route-unique `idPrefix` (`home`, `archive`, `sprint-1`, `preview-*`, `not-found`) rendering the per-route skip link + `<main id={`${idPrefix}-main`}>`; all section `aria-labelledby`/heading IDs were replaced with explicit `aria-label`s. Root-layout static skip link removed. `check-ui` now navigates home → archive → detail → archive → home and asserts zero duplicate IDs, valid labels on the visible page, active skip target on the visible main, and skip-link focus after navigation (63/63). |
| Dark spotlight hover used `--c2-blue-deep: #3f5cff`, dropping translucent on-blue text to ~3.7–4.15:1 | major | **Fixed.** Dark `--c2-blue-deep` is `#2740cf` (solid 7.13:1; alpha text month 5.83, label 5.62, note 6.22); `PLAN.md`, `check-ui.cjs` (`rgb(39,64,207)`), and evidence ratios updated. |
| Reduced-motion users still received the 240ms theme cross-fade (specificity) | minor | **Fixed:** toggle skips `.c2-theme-transition` under reduced motion; CSS reduced-motion block overrides theme-transition selectors at matching specificity; check-ui asserts instant switch with 0s transition. |
| Toggle cleanup cleared timer but not `.c2-theme-transition` on early unmount | minor | **Fixed:** cleanup removes the class. |
| Scroll restoration rAF not cancelled on cleanup (stale scroll on rapid navigation) | minor | **Fixed:** stores/cancels the rAF and guards restores with a `cancelled` flag. |
| `check-ui` lacked system-dark default and post-navigation ID/skip-link coverage | minor | **Fixed:** added empty-storage `prefers-color-scheme: dark` boot check and multi-route mounted-DOM uniqueness/label/skip-link checks. |
| Docs overstated button hover lift as `-4px` + scale | minor | **Fixed:** README/PLAN/evidence now state cards/archive rows/spotlight `-4px` + 1.012 and buttons `-2px` with lift shadow. |
| Cross-year date ranges could overflow nowrap week/archive date cells | minor | **Fixed:** `.c2-week-head` wraps, `.c2-week-range` and `.c2-archive-dates` allow wrapping. |
| Stale `scrollbar-gutter` mentions (docs/comment), straight quotes in demo prose, leftover `conceptLabel`/`c2-strip-concept` names, unguarded `matchMedia` in reveal | nits | **Fixed:** wording removed, demo quotes curled, renamed to `gridLabel`/`c2-strip-grid`, `matchMedia` guarded. |

**Pass 2 (final tree): `VERDICT: NO BLOCKERS`** — both blockers and all minor
behavior fixes verified from source (zero hard-coded page heading IDs; route-scoped
main IDs; dark blue-deep ratios; reduced-motion toggle; cleanup; rAF cancellation;
cross-year wrapping; system-dark and post-nav checks). Remaining non-blocking notes
were docs-only and fixed: PLAN hover wording, README/AGENTS project-map skip-link
location + `C2Page`, evidence `100vw` residual wording. The reviewer's future-proofing
note about a fixed `not-found` prefix only matters if 404s are ever client-navigated
(as separate cached routes); in M1 404s are entered by full loads and the check
confirms mounted 404s do not collide.

### ui-inspector findings — **VERDICT: CLEAN**

Vision inspection of the live final preview across both themes, four viewports
(375×812, 768×1024, 1024×768, 1440×900), pages `/`, `/archive`, `/archive/sprint-1`,
`/preview/complete`, `/preview/empty`, `/not-a-real-page`, the topic brief dialog
(375/1440, light/dark), hover lift, and Today/upcoming rows. 0 P0/P1/P2 findings,
console clean everywhere (only the expected 404 resource message on the invalid URL),
theme persistence and scroll restoration confirmed, no horizontal overflow, hover lift
not clipped at 1440/375, table headers aligned, 3-column footer collapses cleanly,
focus ring visible.

| ID | Severity | Observation | Disposition |
| :--- | :--- | :--- | :--- |
| F-01 | P3 | 1440, archive detail stamp's 8px orange offset shadow extends from the card's right edge (1376) to ~1384, past the grid content edge | Accepted as the deliberate hard-stamp motif; it sits inside the 64px gutter, causes no overflow/clipping (`scrollWidth == clientWidth`), and stays within viewport |
| F-02 | P3 (pending axe) | Muted date/caption/Done mono labels flagged as riskiest contrast pairs | Verified: the 1076-check audit ran axe-core in both themes on every route/viewport with 0 violations; computed ratios muted/paper 6.49 light / 8.87 dark, muted/panel 6.96 / 8.13, Done status uses muted text ≥6.49:1 |
| F-03 | Info | `/preview/empty` re-shot in dark; light shares verified components | Covered by the light-theme audit at all five viewports including `/preview/empty` and axe clean |
| F-04 | Info | Playwright `fullPage` capture initially showed unrevealed content at opacity 0 | Confirmed capture artifact; real scrolling reveals all content (opacity 1, IntersectionObserver active) and is covered by reveal checks |

Rubric: SP/LYT 4 · GM 4 · TY/TYP 4 · FM/INT 4 · PF/PERF 4 · UXW 4 · IA 3 · ACC 3
(ACC risk resolved by the axe evidence above). No blockers.

## Residual notes

- No backend/auth/admin yet (M2+ scope unchanged: topic bank, draw preview/rerun/
  accept, publish, manual completion, auto-archive, removal, passphrase auth).
- Concept 01 and Concept 03 visual explorations were retired; their historical
  evidence files carry a superseded banner.
- Below-`lg` topic sheet uses `100vw` to span the viewport edge-to-edge; `<main>` focus
  outline is suppressed after the skip link as a non-interactive landmark.
- The 404 streamed error shell (`/archive/sprint-2`) renders client-side without the
  inline boot script; theme is applied in a mount effect (brief unstyled theme swap on
  hard load of that invalid sprint URL only). Unmatched paths now serve static 404
  HTML with the full boot script.
