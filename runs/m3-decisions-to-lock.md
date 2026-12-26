# M3 Decisions to Lock — Topic Bank + Two-Stage Draw

## Decisions Locked (Gate 0 ADRs)

All 15 ADRs from Gate 0 are the single source of truth for M2+ implementation:
- `runs/m2-gate0-ADRs.md` — 15 ADRs (auth, schema, draw, archive, caching, DeepSeek, etc.)
- `runs/m2-gate0-erd.md` — ERD with 9 tables, RLS deny-by-default, UUID PKs
- `runs/m2-gate0-usecase.md` — 20 owner/visitor flows, 12 derived rules

These are **not** up for revision. They are the locked design contract.

---

## M3-Level Technical Decisions (Document for Implementation)

These decisions need to be made before M3 code starts but are implementation-details,
not product-questions. They are documented here for the implementation team.

### 1. Topic Bank Generation

| Aspect | Decision | Reference |
|---|---|---|
| **AI provider** | DeepSeek (configurable via `DEEPSEEK_MODEL` env var, default `deepseek-chat`) | ADR-013 |
| **Generation flow** | draft → review → save (two-stage) | ADR-013 |
| **Merge/replace choice** | On copy from past sprint: merge existing topics with new AI generate, or replace entirely | ADR-013 (implicit in topic bank design) |
| **Per-sprint bank** | Each sprint has its own topic bank; not shared across sprints | ADR-004 (two-stage draw per-sprint) |
| **Fallback when no API key** | Empty bank; owner adds topics manually via admin UI | ADR-009 (production starts empty) |

### 2. Two-Stage Draw Validation Rules

| Aspect | Decision | Reference |
|---|---|---|
| **Stage 1** | Topics → presenters assignment. Each topic assigned to exactly one presenter. | ADR-004 |
| **Stage 1 accept** | Stage 1 can be accepted only when: presenters exist + topics exist. No slot-level constraints. | ADR-004 (implicit) |
| **Stage 1 rerun** | Stage 1 can be rerun if topic bank or presenter list changes. Previous assignments are cleared. | ADR-004 |
| **Stage 2** | Presenter pairs → dates assignment. Each pair gets 2 presenters assigned to one date slot. | ADR-004 |
| **Stage 2 accept** | Stage 2 can be accepted only when: all slot pairs are assigned + all date slots have valid pairs. | ADR-004 |
| **Stage 2 rerun** | Stage 2 can be rerun if date list changes or presenters/topics change. Previous date assignments are cleared. | ADR-007 (date edit invalidation) |
| **Override rules** | Stage 2 can override Stage 1 assignments. Accepting Stage 2 clears Stage 1 acceptance status. | ADR-007 |
| **Draw success condition** | Both Stage 1 and Stage 2 accepted + all slots have valid assignments + topic counts match topic_target | ADR-004 (publish gate) |

### 3. Publish Gate Conditions

| Condition | Rule |
|---|---|
| **Both draws accepted** | Stage 1 accepted + Stage 2 accepted |
| **All slots valid** | Every slot has a presenter pair assigned + a date |
| **Topic count match** | Total topics assigned ≤ `topic_target` from sprint settings |
| **Unpublish → draft** | When unpublished, sprint returns to `draft` status; Stage 1/2 acceptance cleared; dates remain but are editable |
| **Re-publish** | After unpublish, both draws must be re-accepted before publish returns to `published` |

### 4. Archive Immutability

| Aspect | Rule |
|---|---|
| **Snapshot on completion** | When all slots marked `completed`, a snapshot is taken: `slots` row captures the slot state at that moment (ADR-005) |
| **Archive access** | Archived sprints read from `slots` snapshot; no further edits allowed |
| **Soft-remove** | Published/archived sprints can be soft-removed (`removed_at` set); RLS deny-by-default applies |
| **Hard-delete** | Only draft sprints can be hard-deleted; accepted/published/archived sprints are soft-only |
| **Immutability enforcement** | Once archived, the `slots` data cannot be modified; any changes require reopening from archive (returns to draft) |

### 5. Date Edit Invalidation (ADR-007)

| Aspect | Rule |
|---|---|
| **Stage 1 stays accepted** | Stage 1 topic→presenter pairs remain accepted and unchanged across date edits (ADR-007: "Date Edits Invalidate Stage 2 Only") |
| **Stage 2 acceptance cleared** | `sprints.draw_date_accepted_at` is null'd and the `draw_drafts` stage='date' row deleted; Stage 2 must be rerun and re-accepted |
| **Preservation logic** | Stage 1 topic→presenter assignments are preserved; only the date→pair mapping is reset |
| **User prompt** | UI warns: "Editing dates clears Stage 2 acceptance. Stage 1 topic→presenter assignments stay accepted and unchanged. Rerun and re-accept Stage 2 to publish." |

> Note: corrected to follow locked ADR-007 (ADR is the single source of truth). Earlier wording here said Stage 1 acceptance was cleared; the locked ADR says Stage 2 only.

### 6. Roster Removal Guards

| Aspect | Rule |
|---|---|
| **Blocked when in use** | Presenter removal is blocked when the presenter is assigned to a non-archived, accepted, or published slot |
| **Allowed when free** | Presenter removal is allowed when: no assignments in non-archived accepted/published slots |
| **Warning UI** | Removal action shows: "Cannot remove: presenter is assigned to active sprint slots. Remove from slots first." |
| **Hard-delete vs soft-delete** | Soft-delete (`removed_at` set) for all cases; hard-delete only for draft sprints with no assignments |

### 7. Session Expiry / Tampering / Refresh

| Aspect | Rule |
|---|---|
| **12h expiry** | Cookie `c2_session` expires 12h after creation (`maxAge: 12*60*60`) |
| **Tampering** | Verified via scrypt timing-safe compare on each protected route access |
| **Refresh on activity** | Session cookie refreshes (extends expiry) on each admin action (login-protected route) |
| **Concurrent session** | Only one active session per user (new login overwrites old cookie) |
| **Logout** | Clears `c2_session` cookie; redirect to `/admin/login` |

### 8. Rate-Limit DB Integration

| Aspect | Current | M3 Action |
|---|---|---|
| **Schema** | `admin_login_attempts` table generated in migration (`drizzle/0000_sour_wong.sql`) | Already done |
| **Auth action stub** | `checkRateLimit` always allows; TODO comment for DB replacement | Replace with Supabase DB query: `SELECT attempts, last_attempt_at FROM admin_login_attempts WHERE key = $1 AND window_start = $2; INSERT ON CONFLICT key, window_start SET attempts = attempts + 1, last_attempt_at = now()` |
| **Rate limit policy** | 5 attempts per 15-minute window per IP | Locked in auth action logic; just needs DB wiring |
| **Lockout UI** | After 5 failed attempts, show time until reset | Implement from `window_start` + `resetAt` calculation |

---

## M3 Roadmap (in order)

| Milestone | Exit Criteria |
|---|---|
| **M3** | Topic bank + two-stage draws (full CRUD); publish/completion/archive lifecycle tested on real data; auth/RLS/domain tests pass with DB integration |
| **M4** | Hardening + launch: reopen/undo from archive, runbook, verifier/reviewer/ui-inspector clean |
| **M5** | Production live; no demo fixtures; all gates pass with real data |

---

## Next Step: M3 Work Package 1

**Topic bank + two-stage draws API** — Implement the DeepSeek→topics pipeline, Stage 1 draw (topics→presenters), Stage 2 draw (pairs→dates), with preview/rerun/accept UI, and the publish gate condition.

All Gate 0 ADRs remain locked. No product questions open. This document records the M3-level technical decisions for implementation clarity.

*If any decision needs revision, raise it before M3 code begins.*