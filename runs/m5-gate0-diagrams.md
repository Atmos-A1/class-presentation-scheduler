# M5 Gate 0 — Diagram Baseline Evidence (2026-12-26)

## Finite baseline (per `ENGINEERING.md` Gate 0 + `USE-CASE-DIAGRAMS.md`)
All sources are uncompressed draw.io XML (`mxGraphModel`), text-diffable, no committed SVG/PNG exports.

| # | Artifact | Purpose |
|---|---|---|
| 1 | `docs/diagrams/c4-l1-context.drawio` | C4 L1 system context: Owner, Visitor, application, `<<external>>` Supabase Postgres + DeepSeek API |
| 2 | `docs/diagrams/c4-l2-container.drawio` | C4 L2 containers: browser, proxy, public cached pages, admin pages, server actions, cached schedule builder, Postgres, DeepSeek |
| 3 | `docs/use-cases/class-presentation-scheduler.drawio` + `docs/use-cases/register.md` | Use-case diagram (1 boundary, 2 human actors, 2 external systems, 25 verb-noun use cases, 1 `<<include>>`) + 25-row register with preconditions, numbered main/alternate scenarios, postconditions, and test traceability |
| 4 | `docs/diagrams/domain-model.drawio` | ERD of 9 tables with FK relationships and archive snapshot columns |
| 5 | `docs/diagrams/sequence-critical.drawio` | Finite critical sequence list (4 diagrams in one source file): S1 owner login & rate limit; S2 Stage 1 accept → publish topics before dates (ADR-016); S3 date edit → Stage 2 → timed timetable; S4 complete slots → archive snapshots |

## Validation
- `xml.etree.ElementTree` parse: 5/5 files valid; unique `mxCell` IDs and all `source`/`target` references resolve; cell counts 11, 19, 61, 18, 85 (S1–S4).
- Register: 25 rows (`UC-CPS-01`…`UC-CPS-25`), 25 `Implemented`, 0 `Not implemented`; every implemented row traces to `scripts/check-ui.cjs`, `src/lib/*.test.ts`, or `src/actions/*.test.ts`.
- Drift reconciliation: `runs/m2-gate0-usecase.md` annotated as historical baseline and reconciled with ADR-016 (publish before dates, manual archive requiring dated+completed slots, undated Stage 1 slots, date-edit slot handling, step redirects).

## Gate verdicts
- verifier: typecheck PASS, lint 0/0, tests 50/50 (6 files), build PASS; E2E `check:ui` 61/61 after rebuild (E2E covers Option 1, copy-from-past and manual Stage 2 override; Up Next reveal window covered by unit tests in `schedule.test.ts`).
- `UC-CPS-07` covered by `src/actions/topics.test.ts` (3 Vitest cases with mocked fetch); `UC-CPS-25` reveal window now reads `site_settings.reveal_lead_days` (wired through `buildPublicSchedule` → `selectSchedule` → `isUpNextRevealed`, default 3) with a test in `schedule.test.ts`; total unit tests 50/50.
- reviewer: round 1 — 4 blockers; round 2 — 1 blocker (reveal lead days doc vs code); fixed by wiring `site_settings.reveal_lead_days` through `selectSchedule` + new test; round 3 — `VERDICT: NO BLOCKERS` (2 nits applied: shared `REVEAL_DAYS_BEFORE_END` constant, evidence wording).
