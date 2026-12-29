# Class Presentation Scheduler

A public, phone-first schedule that answers one question for a class: **who presents
which topic, and when?** Students open the site, see the next presentation and the
full sprint timetable, then check the archive for past sprints.

This repository is at **Milestone 5**: a Supabase/Postgres-backed app with a
public read-only schedule and a private owner admin (auth, roster, sprints,
topics, two-stage draws, publish/archive/reopen lifecycle). Production starts
empty (ADR-009); demo fixtures live only in tests.

## Design — Timetable grid (locked)

The final M1 design is the **Timetable grid** direction, promoted to the site root:

- **Identity:** light "paper" theme and a dark "night" theme, ink and structural
  rules, cobalt for structure/links/spotlight, signal orange for Today and preview
  signals, sharp 4px card radius, and a visible 4 / 8 / 12-column guide grid with a
  numbered ruler on every page.
- **Type:** Anton (display names and oversized numerals), Archivo (body/UI), IBM Plex
  Mono (labels, dates, annotations, statuses). 1.25 type scale; smallest text 14px,
  body 16px.
- **Explanatory copy:** masthead tagline, a four-cell "Read the grid" legend (Done,
  Today / Next, Upcoming, Topic brief), one sentence per section, sheet hints, and a
  footer colophon.
- **Components:** week-grouped timetable cards with a compact date column, a blue
  "Next up" spotlight, completion panel, archive ledger cards, archived sprint stamp,
  and a native `<dialog>` topic brief.

### Interaction polish

- **Dark mode:** a masthead toggle switches between light and dark; the choice is
  stored in `localStorage` (`c2-theme`), defaults to `prefers-color-scheme`, and is
  applied pre-paint by an inline boot script. Switching adds a short-lived
  `.c2-theme-transition` class so surfaces, text, borders, and shadows cross-fade
  (240ms), then returns to normal hover transitions.
- **Scroll reveals:** `[data-c2-reveal]` blocks (section heads, dividers, week
  headers, timetable cards, archive cards, empty states) fade in with a 14px upward
  translate via `IntersectionObserver`, staggered up to 55ms per item entering
  together, revealed once, with no layout shift. Hiding only applies while
  `html.c2-reveal-ready` is present, so no-JS and reduced-motion visitors see
  everything immediately. Each route renders its own skip-link/main pair with a
  unique route-scoped ID (`home-main`, `archive-main`, `sprint-1-main`, preview
  prefixes) and names sections with `aria-label`, so hidden routes kept by the Next
  router cannot duplicate IDs or capture labels or skip links after client
  navigation.
- **Card hover lift:** timetable cards, archive rows, and the spotlight lift on
  hover with `translateY(-4px)`, scale `1.012`, multi-layer diffuse shadow, and a
  blue border highlight in 200ms ease-out; buttons lift `translateY(-2px)` with the
  lift shadow. Separate light/dark shadow tokens keep the depth readable on both
  themes.
- **Compact layout:** page gutters are 1rem (mobile), 1.25rem (≥640), and 2rem
  (≥1024) with an 86rem content cap; the date column is 2.75rem mobile / 3.5rem
  desktop with compact day numerals so cards get more horizontal room.
- **Scroll restoration:** `C2ScrollRestoration` stores the scroll offset per route in
  `sessionStorage` (`c2-scroll:<pathname><search>`), sets
  `history.scrollRestoration = "manual"`, saves on scroll (debounced), link clicks,
  popstate, and pagehide, and restores after content mounts. Leaving and returning to
  a route — via links or browser Back — returns to the saved offset.

## What is in M1

- **Home (`/`)** — current sprint hero with date range, done count and a 30-tick
  progress bar; the "Next up" blue spotlight (tagged TODAY when the next slot is
  today); the "Read the grid" legend; "This sprint" timetable grouped by week with
  completed cards dimmed in place (`✓ Done`); and, once the reveal window opens
  (3 calendar days before the current sprint ends), a grid divider and the next
  sprint's full "Up next" agenda.
- **Topic details** — every card and the spotlight open a native `<dialog>` with the
  date, sprint, Presented state (for completed slots), presenter, title, discipline
  tag, and description. It is a full-bleed bottom sheet on phones (capped at 480px
  and centered on wider sub-`lg` screens) and a centered 480px panel at `lg` and
  up. It closes via the close button, backdrop, Escape, or dragging the handle
  down, and restores focus and scroll when dismissed.
- **Archive (`/archive`)** — newest-first ledger cards of finished sprints; each
  opens a read-only **archive detail (`/archive/[sprintId]`)** where every card is
  completed. Unknown or non-archived IDs show the 404 page.
- **Hidden preview states (`/preview/[state]`)** — `midterm`, `complete`, `empty`,
  and `archive-empty`; `noindex`, with a visible preview banner, not linked from the
  public pages.
- **404** — shared not-found page linking back to the current schedule and archive.

## Demo data

The demo "now" is fixed at **Tuesday 2026-03-31, `Africa/Lagos`** so every page can
be prerendered. Fixtures in `src/data/demo.ts` are fictional and deterministic:

| Sprint | Status | Dates | Done |
| :--- | :--- | :--- | :--- |
| Sprint 1 | archived | 12 Jan – 20 Feb 2026 | 30 / 30 |
| Sprint 2 | published (current) | 23 Feb – 3 Apr 2026 | 26 / 30 |
| Sprint 3 | published (Up next) | 6 Apr – 15 May 2026 | 0 / 30 |

The next slot is today's Sprint 2 slot: *Rate Limits and Backpressure* by Samuel Ojo
(Systems & Networking). There are 20 fictional presenters and 30 unique topics per
sprint across all 8 disciplines.

Later milestones replace the fixtures with Supabase/Postgres data, add private
admin auth, topic-bank generation via DeepSeek, draws, publishing, completion,
and archiving.

## Stack

- [Next.js 16.5.3](https://nextjs.org) App Router (`src/`) with `cacheComponents`
- React 19.3.1, TypeScript, Tailwind CSS 4.3.3 via `@tailwindcss/turbopack`
- Anton (display), Archivo (body), IBM Plex Mono (labels/metadata) via `next/font/google`
- Vitest 5.1.2 for pure logic and fixture tests

## Getting started

```bash
npm install
npm run dev        # http://localhost:3000
```

Production preview:

```bash
npm run build
npm run start -- -p 3100   # http://localhost:3100
```

## Scripts

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Dev server (`next dev`) |
| `npm run build` | Production build (`next build`) |
| `npm run start` | Serve the production build (`next start`) |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest unit tests (logic and demo fixtures; does not run the build) |
| `npm run check:ui` | Playwright interaction smoke check against the production preview at `http://localhost:3100` (or `PREVIEW_URL`): topic brief, navigation, theme toggle and system-dark default and persistence, scroll reveals, hover lift, compact layout, scroll restoration, reduced motion, no-JS, 320px reflow, unique IDs/skip link after client navigation, preview states, 404s, and copy terminology. Needs Playwright resolvable locally, via `PLAYWRIGHT_MODULE`, or from the global Playwright MCP install |

## Routes

| Route | Description |
| :--- | :--- |
| `/` | Public home: current sprint hero, spotlight, legend, timetable, revealed Up next |
| `/archive` | Archived sprints, newest first (empty state supported) |
| `/archive/[sprintId]` | Archived sprint schedule; 404 for unknown/non-archived IDs |
| `/preview/midterm` | Edge state: mid-sprint, 12 of 30 done, Up next hidden |
| `/preview/complete` | Edge state: all slots complete, completion panel shown |
| `/preview/empty` | Edge state: no published sprint |
| `/preview/archive-empty` | Edge state: archive with no sprints |
| any unknown path | Shared 404 via `not-found.tsx` |

## Project structure

```
src/
  app/
    layout.tsx                 Anton/Archivo/IBM Plex Mono, metadata, sheet provider,
                               scroll reveal, scroll restoration, pre-paint theme +
                               reveal boot script
    globals.css                Tailwind import only
    timetable.css              scoped light/dark tokens, grid, cards, hover lift,
                               reveals, theme transition, sheet CSS, load motion
    page.tsx                   /
    not-found.tsx              404
    archive/page.tsx           /archive
    archive/[sprintId]/page.tsx /archive/[sprintId]
    preview/[state]/page.tsx   hidden edge-state previews
    icon.svg                   favicon
  components/
    timetable/
      c2-chrome.tsx            C2Page (per-route skip link + main id), strip, masthead,
                               ruler, guides, footer, preview banner
      c2-home.tsx              hero, progress ticks, legend, sections, Up next
      c2-spotlight.tsx         blue spotlight, completion panel, legend
      c2-timetable.tsx         week-grouped timetable cards and statuses
      c2-archive.tsx           archive list and archived sprint detail
      c2-sheet-provider.tsx    native <dialog> topic brief
      c2-slot-button.tsx       shared trigger for any card or spotlight
      c2-theme-toggle.tsx      light/dark toggle; persists choice, transition class
      c2-scroll-reveal.tsx     IntersectionObserver reveal with stagger
      c2-scroll-restoration.tsx per-route scroll save/restore in sessionStorage
    icons.tsx                  stroke icon set (arrows, check, close, moon, sun)
  content/copy.ts              all user-visible copy
  data/demo.ts                 demo constants, fixtures, schedule builders
  data/demo.test.ts            fixture tests
  lib/schedule.ts              ISO date, grouping, reveal, selection, Intl formatting
  lib/schedule.test.ts         helper tests
  types/schedule.ts            shared M1 domain types
scripts/
  check-ui.cjs                 Playwright interaction + feature smoke check
runs/                          milestone evidence and verdicts
```

## Design notes

- Tokens and `.c2-*` selectors are single-sourced in `src/app/timetable.css`. Light
  theme: paper `#f2f1ec`, panel `#faf9f5`, ink `#121310`, muted `#55574f`, cobalt
  `#1b36d8`, orange `#ff5c1c`. Dark theme (`:root[data-theme="dark"]`): paper
  `#0d1014`, panel `#151a20`, ink `#f2f1ea`, muted `#a9b2ba`, cobalt `#2f4df0`,
  blue ink `#93a6ff`, orange `#ff7a45`. Semantic tokens cover on-blue, on-orange,
  ink-block, card borders, card/lift/blue shadows, and focus rings so every
  component adapts to both themes.
- The exposed 4 / 8 / 12-column grid stays visible behind content as a ruler and
  vertical guides. Outer gutters stay slim (1rem → 1.25rem → 2rem) and the content
  cap is 86rem so cards use the viewport without horizontal overflow.
- Load motion (CSS-only, base styles visible) runs on above-fold blocks: strip,
  masthead, ruler ticks, hero name, progress panel with sequentially filling ticks,
  spotlight (children staggered), legend, archive hero, detail stamp, and sheet
  contents. Below-fold blocks use the IntersectionObserver reveal instead, so
  wrapper transforms never fight card hover transforms.
- Accessibility: native modal `<dialog>` for focus trapping and top-layer
  semantics, skip link, visible `:focus-visible` rings, text + icon pairing for
  status colors, real heading order, locale-aware `Intl` dates, 44px minimum
  targets, 14px minimum secondary text, no horizontal scroll (including 320px and
  text-spacing overrides), and `prefers-reduced-motion` disabling reveals, load
  animations, theme/hover transitions, and lifts. No-JS visitors see the full page.

## Milestones

1. **M1** — public visual prototype with demo data (retired).
2. **M2–M5 (this repo state)** — Supabase/Postgres + Drizzle schema, owner auth,
   admin sprint/roster management, DeepSeek topic bank, draw preview/accept, publish,
   manual completion, archive/reopen, removal flows, and live settings.

See `PLAN.md` for the M1 plan and `runs/` for verification evidence.
