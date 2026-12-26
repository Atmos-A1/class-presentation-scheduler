# M2 Gate 0 — Use-Case Model (historical baseline)

> **Current source of truth:** `docs/use-cases/class-presentation-scheduler.drawio` + `docs/use-cases/register.md` (25 UC-IDs, pre/postconditions, and test traceability). This M2 model is retained for history and reconciled below with ADR-016 and the M5 implementation; `[not implemented]` and `[superseded]` items mark drift.

## Actors

| Actor | Description |
| :--- | :--- |
| **Owner** | Single site administrator. Creates/edits sprints, configures settings, manages presenters, runs two-stage draws, publishes/unpublishes, archives/unarchives, removes/restores sprints. Authenticated via passphrase + HttpOnly session cookie. |
| **Visitor** | Public site visitor. Views current schedule, archive sprints, topic details. No authentication. |

## Use Cases

### Owner Paths

1. **Login** — Enter passphrase → verify via scrypt timing-safe compare → create signed 12h HttpOnly session cookie → redirect to `/admin`.
2. **Settings** — Edit course title, timezone, active weekdays (Mon–Fri default), up-next reveal lead days (default 3). Persist to `site_settings`.
3. **Manage Presenters** — Add/remove/rename presenters (name only). Presenter records have soft `removed_at`; removable only when not assigned to active published slots.
4. **Create Sprint** — New sprint starts in `draft` status. Set name, `topic_target` (default 30), `start_date`, `end_date`. Persist to `sprints`; submitting lands on that sprint's Topic Bank (`/admin/topics?sprint=<id>`).
5. **Topic Bank — Manual Add** — Add a single topic: title, description, discipline (one of 8 fixed). Assign `position`. Store in `topics` with `sprint_id` FK.
6. **Topic Bank — Copy From Past** — Select a past sprint → choose **Merge/append** (skip exact duplicate titles, report added/skipped) or **Replace** (confirm, clear, then copy). Per-sprint bank; copy operates within the target sprint.
7. **Topic Bank — DeepSeek Generate** — Enter count (default 30) + optional freeform guidance → DeepSeek draft → owner reviews each draft → save accepted drafts to bank; reject/discard others. Only saved drafts enter the bank. Model configurable via `DEEPSEEK_MODEL` env (default `deepseek-chat`).
8. **Stage 1 Draw** — Trigger topic→presenter draw. Validation: `presenterCount ≤ topicCount ≤ 2 × presenterCount`. Cycle: **preview** (random balanced allocation, one per topic, 1–2 per presenter, every presenter ≥1) → **rerun** (redraw whole draft) → **accept** (save accepted pairs to `draw_drafts.stage=topic` and create **undated** slot rows; lands on Sprint Dates). No dates are required before Stage 1 (ADR-016).
9. **Stage 2 Draw** — After Stage 1 accept (draft or published sprint): owner generates/edits weekday dates → trigger date draw. Validation: date count must equal accepted pair count. Cycle: **preview** (random pair→date assignment, one pair per date, each presenter ≤1 per date) → **rerun** → **accept** (write dated slots, `sprints.draw_date_accepted_at`, land on Lifecycle). Date edits clear `presentation_date`/`completed_at` on slots but keep Stage 1 pairs (ADR-007, ADR-016).
10. **Manual Override** (after Stage 2 accept) — Owner may swap topics between presenters or move a pair to another date. Constraints re-validated; override logged to `audit_log`.
11. **Publish [reconciled with ADR-016]** — Gate: Stage 1 accepted + at least one slot/pair + topic count ≤ `topic_target`; Stage 2/dates are **not** required. On publish: status → `published`, `published_at` set. With undated slots the public shows "Topics assigned" / "Who presents what" with "Dates are to be announced"; once Stage 2 accepts dates it upgrades to the timed timetable without re-publishing.
12. **Unpublish** — Return sprint to `draft` status; hide from public; unlock dates/draws for editing; preserves accepts until edits invalidate.
13. **Mark Done** (per slot) — Owner confirms any slot in current sprint as done (even before its date). `completed_at` set on slot.
14. **Undo Completion** — Confirmation-guarded while sprint is current. Clear `completed_at` on the slot.
15. **Archive Sprint [reconciled with ADR-016]** — Manual confirmation-guarded action (no auto-archive). Requires every slot dated and completed; writes frozen snapshot columns and `status='archived'` in one transaction.
16. **Reopen Archive** — Confirmation-guarded. Archived sprint returns to `published`/`current` status so completion can be undone; owner may archive again manually once all slots are dated and completed.
17. **Soft-Remove Sprint** (published/archived) — Mark sprint `removed_at` set; hidden from public/archive lists; restorable. Excluded from Current/Up next.
18. **Hard-Delete** (draft only) — Permanently delete a draft sprint and all its data with confirmation.
19. **Remove Presenter/Topic** — Blocked when used in a non-archived accepted/published slot. Reassign or clear first. Archive retains snapshot; active roster removal never changes archive pages.
20. **Logout** — Clear HttpOnly session cookie.

### Visitor Paths

1. **View Current Schedule** — `/` renders the timed Timetable grid for current sprint (earliest published, unarchived, non-removed by start date), or the "Topics assigned" / "Who presents what" with "Dates are to be announced" presenter→topic view when slots are undated (ADR-016). Dark mode, scroll reveals, hover lift, compact layout, scroll restoration.
2. **View Archive** — `/archive` lists archived sprints (newest-first). `/archive/[sprintId]` renders frozen snapshot of that sprint's schedule (reads snapshots from `slots`, never live joins).
3. **View Up Next** (`UC-CPS-25` in register) — Next published, unarchived, non-removed sprint by start date; public only when `today ≥ current.end_date − reveal_lead_days` (calendar days, resolved in configured timezone).
4. **Topic Detail** — Open from any card: native `<dialog>` bottom sheet (phone) or centered panel (≥1024px). Shows date, sprint name, Presented state when completed, presenter, title, discipline tag, description. Focus trap, Escape to close, scroll/restore on close.

## Derived Rules (Encode as Tests)

1. **Topic draw bounds:** block if `topics < presenters` or `topics > 2 × presenters`.
2. **Balanced allocation:** counts differ by ≤1; every presenter ≥1; every topic used exactly once.
3. **Date draw bounds:** date count must equal accepted pair count; one pair per date.
4. **Current / Up next:** computed from published, unarchived, non-removed sprints by start date; Up next hidden outside reveal window.
5. **Publish gate [reconciled with ADR-016]:** Stage 1 accepted, at least one slot/pair, topic count ≤ target; dates/Stage 2 optional at publish time.
6. **Date edits invalidate Stage 2 only:** clears `presentation_date`/`completed_at` on slots and the date draw draft; Stage 1 pairs stay accepted; Stage 2 must be re-drawn/re-accepted.
7. **Unpublish → Draft:** hides immediately, unlocks dates/draws, preserves accepts until edits invalidate.
8. **Archive [reconciled with ADR-016]:** manual, confirmation-guarded; requires all slots dated and completed; snapshots written in same transaction as status change.
9. **Reopen:** archived only; confirmation; published/current subject to earliest-active rule; no automatic re-archive.
10. **Removal guards:** soft-remove published/archived (restorable, excluded from current/up-next); hard-delete only drafts; block presenter/topic removal when used in non-archived accepted/published slot.
11. **Archived snapshot:** archive pages read frozen snapshot data, never live joins.
12. **Invalidation:** public-affecting mutations invalidate relevant public cache tags in the same request.