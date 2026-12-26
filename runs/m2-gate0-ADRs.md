# M2 Gate 0 — Architecture Decision Records (ADRs)

## ADR-001: Scrypt Passphrase Authentication (2026-12-25)

**Status:** Locked

**Context:** Owner authentication must be secure yet suitable for Vercel serverless environment. No public accounts; single owner only.

**Decision:** Use Node `crypto.scrypt` for passphrase hashing. Hash stored in env var `ADMIN_PASSPHRASE_HASH`; never in DB. Login: timing-safe verify, 5 failures per 15 min per IP via DB-backed `admin_login_attempts` counter. Session: signed HMAC-SHA256 token with `ADMIN_SESSION_SECRET` (iat/exp 12h + nonce); cookie HttpOnly, SameSite=Lax, Secure in production.

**Alternatives considered:**
- JWT-only approach: rejected — no secure storage on client for secret, harder to invalidate.
- Bcrypt: rejected — not available in Vercel edge runtime; scrypt is Node built-in.

**Consequences:** Login rate limiting works via DB; session survives 12h; logout clears cookie. Hash re-generation = env update + redeploy.

---

## ADR-002: Snake_Case Schema + UUID PKs (2026-12-25)

**Status:** Locked

**Context:** Project has no prior DB schema; new project needs consistent naming.

**Decision:** All tables use snake_case column names; all PKs are UUID `gen_random_uuid()`. Table names: `site_settings`, `presenters`, `sprints`, `topics`, `slots`, `draw_drafts`, `sprint_dates`, `audit_log`, `admin_login_attempts`.

**Alternatives considered:**
- CamelCase or PascalCase: rejected — inconsistent with existing codebase conventions and team convention.
- Serial/auto-increment PKs: rejected — distribution issues for Vercel + Supabase; UUIDs are portable.

**Consequences:** Drizzle schema uses `uuid`; migrations use `random_uuid()`. Application code must import `crypto.randomUUID()` or use Supabase-generated UUIDs.

---

## ADR-003: RLS Deny-By-Default (2026-12-25)

**Status:** Locked

**Context:** Multi-tenant SaaS patterns not desired; single owner model. DB access must be server-only.

**Decision:** RLS enabled on every table. Revoke `anon` and `authenticated` grants. No permissive policies (e.g., no `SELECT for anon`). All data access via Supabase service-role connection in server actions/server components. DB tests assert `anon cannot select/insert/update/delete`.

**Alternatives considered:**
- Permissive anon policies (e.g., `SELECT on topics`): rejected — violates owner privacy; data would be publicly readable before auth is implemented.
- Row-level policies per-role: would add complexity; deny-by-default is simpler and more secure for single-owner model.

**Consequences:** Every query/mutation must go through server-side code. No direct DB access from client components or browser. Migration tests must verify anon denial.

---

## ADR-004: Two-Stage Draw Workflow (2026-12-25)

**Status:** Locked

**Context:** Need systematic way to assign topics to presenters and then assign dates.

**Decision:** 
- **Stage 1:** Topic → Presenter. Balanced allocation: 1–2 topics per presenter, counts differ by ≤1, every presenter gets ≥1. Validation: `presenterCount ≤ topicCount ≤ 2 × presenterCount`. Cycle: preview → rerun (redraw whole draft) → accept. Nothing saved before accept.
- **Stage 2:** Presenter+Topic pair → Date. Owner enters date range, generates weekday slots, removes/adds individual dates. Draw randomizes pairs across dates: one pair per date, every pair once, each presenter ≤1 per date. Validation: date count must equal pair count. Cycle: separate preview → rerun (whole draft) → accept.
- **Manual overrides** after Stage 2 accept: owner may swap topics between presenters or move a pair to another date; constraints re-validated; override logged to `audit_log`.
- **Date edits** after Stage 2 accept (before publish): clear accepted date assignments; Stage 1 pairs remain accepted; Stage 2 must be re-drawn/re-accepted.

**Alternatives considered:**
- Single-stage draw: rejected — no way to balance presenter loads across dates while keeping topic→presenter constraints.
- Stage 2 before Stage 1: rejected — Stage 1 balances topic distribution; Stage 2 maps to calendar.

**Consequences:** Two separate `draw_drafts` rows per sprint (stage=topic, stage=date). Accept flow is gated by publish check. Manual overrides only after Stage 2 accept.

---

## ADR-005: Archive Snapshot Columns on `slots` (2026-12-25)

**Status:** Locked

**Context:** Frozen archive pages must never read live joins; they must be snapshots.

**Decision:** Archive snapshot columns (`presenter_name_snapshot`, `topic_title_snapshot`, `topic_description_snapshot`, `discipline_snapshot`) stored directly on `slots` table. Populated in the same transaction as auto-archive/re-archive. Archive queries read these columns; no live joins against `presenters`/`topics`.

**Alternatives considered:**
- Separate `sprint_snapshots` table: rejected — extra JOIN required; harder to keep in sync; columns-on-slots is simpler and avoids additional table lookups.
- JSONB payload on `draw_drafts`: rejected — archive needs to read data outside the draw flow; columns on `slots` are closer to the data they describe.

**Consequences:** Archive pages are read-only snapshots. When a sprint is archived, the snapshot columns are populated. When reopened, the sprint returns to published status and snapshot data is retained but no longer the source of truth for edits.

---

## ADR-007: Date Edits Invalidate Stage 2 Only (2026-12-25)

**Status:** Locked

**Context:** Owner may need to edit the date range after Stage 2 has been accepted.

**Decision:** Editing the active weekdays/date range after Stage 2 accept clears the date draw draft (`sprints.draw_date_accepted_at` null'd, `draw_drafts.stage='date'` row deleted). Stage 1 pairs (topic→presenter) remain accepted and unchanged. Stage 2 must be re-drawn and re-accepted before publish.

**Alternatives considered:**
- Editing dates keeps Stage 2 assignments: rejected — date assignments would be nonsensical if the date list changes.
- Re-draw Stage 1 too: rejected — Stage 1 topic→presenter allocation is independent of date list; only Stage 2 needs re-drawing.

**Consequences:** Owner can adjust date range without losing topic→presenter assignments, but must re-run the date draw.

---

## ADR-008: Cache Tags for Public Reads (2026-12-25)

**Status:** Locked

**Context:** Next.js 16 `cacheComponents: true`; need cache invalidation when admin mutates data.

**Decision:** Public read functions (`getSiteSettings`, `getPublicSchedule`, `getArchivedSprints`, `getArchivedSprint`) use `cacheTags` configured for Next.js 16 cacheComponents. Admin mutations (publish, archive, create sprint, etc.) invalidate affected cache tags in the same request via `revalidateTag`. Exact tag names and API calls verified against local Next 16 `cacheComponents` docs during Gate 0 — implementation detail, not a product decision.

**Alternatives considered:**
- No caching (always fresh queries): rejected — would be slow for public pages with no admin activity; cache gives instant empty-state display.
- Manual `revalidatePath`: rejected — cacheTags are the Next 16 recommended approach for data-driven pages; `revalidatePath` works for path-based but not query-based cache keys.

**Consequences:** Public pages may stale for up to the ISR default duration (typically 60s) unless admin action revalidates. Admin actions always revalidate affected tags.

---

## ADR-009: Production Starts Empty (2026-12-25)

**Status:** Locked

**Context:** No demo fixtures in production; owner creates first sprint.

**Decision:** Production database starts with empty `site_settings` (owner must configure course title, timezone, weekdays) and zero sprints. Demo fixtures only in `test/` and `dev/seed` scripts. No fixture data shipped to Vercel production.

**Alternatives considered:**
- Pre-seeded demo sprints: rejected — would conflict with the "owner creates from scratch" model; would also populate presenters/topics that may not match the owner's course.

**Consequences:** First owner action after login is configure settings + create first sprint. M2 exit criteria include "public site serves DB data with empty state."

---

## ADR-010: Supporting Tables `audit_log` + `admin_login_attempts` (2026-12-25)

**Status:** Locked

**Context:** DB-backed rate limiting and action audit trail needed for auth and lifecycle integrity.

**Decision:** 
- **`admin_login_attempts`:** DB-backed rate limit so it works on Vercel serverless. One row per IP per 15-min window `(key, window_start)` unique. Counter `attempts` increments on each failed login; block when `>= 5` within window. Window slides every 15 min.
- **`audit_log`:** Records every mutating action: publish/unpublish, completion/undo, archive/reopen, removal/restore, manual overrides. `actor` is always `'owner'`; `sprint_id` FK to `sprints` (null for global actions like login); `payload` jsonb for details; `created_at` timestamp.

**Alternatives considered:**
- In-memory rate limit (e.g., upstash/redis): rejected — Vercel serverless cold starts lose state; DB-backed is portable.
- Audit log in application memory: rejected — must persist across redeploys; DB is durable.

**Consequences:** Rate limit is reliable on Vercel. Every admin action is traceable via `audit_log`. Both tables have RLS deny-by-default; service-role only.

---

## ADR-011: `sprint_dates` Table vs JSON List on `sprints` (2026-12-25)

**Status:** Locked

**Context:** Need to store the editable list of presentation dates for a sprint.

**Decision:** Separate `sprint_dates` table (not JSON on `sprints`) with unique `(sprint_id, date)`. Enables editable date list (owner can add/remove individual dates), constraints via unique constraint, and easy querying. Position column provides ordering.

**Alternatives considered:**
- JSON list column on `sprints`: rejected — no constraint enforcement (duplicate dates possible), harder to query individual dates, editing requires parse/modify/stringify cycle.

**Consequences:** Date list is queryable via SQL; owner UI can render checkboxes for each date; editing is per-date rather than wholesale list replace.

---

## ADR-013: DeepSeek Flow — Draft → Review → Save (2026-12-25)

**Status:** Locked

**Context:** AI-generated topics enter the per-sprint bank.

**Decision:** Flow is `draft → review → save`. Owner count (default: remaining needed to reach `topic_target` / 30) + optional freeform guidance per generation. Model from `DEEPSEEK_MODEL` env (default `deepseek-chat`; `DEEPSEEK_API_KEY` server-only, never reaches browser). Drafts presented for owner review; only saved drafts enter the bank (edit/regenerate/discard). Errors never mutate the bank; key never reaches the browser.

**Alternatives considered:**
- Save drafts automatically: rejected — would risk low-quality topics entering bank; owner review is gate.
- Client-side model inference: rejected — no browser AI capacity; server-only required.

**Consequences:** Owner always reviews before topics are permanent. Model configurable per-deployment.

---

## ADR-014: Unpublish → Draft (2026-12-25)

**Status:** Locked

**Context:** Need to allow owner to revert a published sprint to draft for editing.

**Decision:** Unpublish sets sprint status to `draft`, hides from public, unlocks dates/draws for editing. Accepts are preserved until edits invalidate (date edits clear Stage 2 only). Republish re-runs the publish gate.

**Alternatives considered:**
- Unpublish → Archived: rejected — archive is final snapshot; unpublish should allow further edits.
- Unpublish → Draft with accepts cleared: rejected — would lose the owner's draw work; preserves accepts is preferred.

**Consequences:** Owner can always go back to edit. Accepts survive minor edits; major edits (date range) require Stage 2 re-draw.

---

## ADR-015: Current / Up Next Selection (2026-12-25)

**Status:** Locked

**Context:** Public pages need to know which sprint is "Current" and which is "Up Next."

**Decision:** 
- **Current:** Earliest published, unarchived, non-removed sprint by `start_date`.
- **Up next:** Next published, unarchived, non-removed sprint by `start_date`; public only when `today ≥ current.end_date − reveal_lead_days` (calendar days, resolved in configured timezone).
- **"Today":** resolved in configured timezone; no fixed demo date, no ambient `new Date()` in rendering.

**Alternatives considered:**
- Fixed demo "now" date: rejected — would not match real-time usage; configured timezone only.
- All published sprints shown equally: rejected — need a single "Current" for the timetable grid.

**Consequences:** Public routing uses these rules to determine which sprint is visible as current vs up next. Reopens and archive state shift the rule (earliest-active still applies).

---

## ADR-016: Topics Visible Before Dates — Publish Gate Decoupled from Stage 2 (2026-12-25)

**Status:** Locked (owner decision; supersedes the Stage 2/date requirements of the earlier publish gate)

**Context:** The owner requires that presentation dates are not locked in before a sprint starts: topics can be generated, presenters assigned, and participants can see the topics they are taking before any dates are assigned.

**Decision:**
- Accepting **Stage 1** creates slot rows for the topic→presenter pairs with `presentation_date = null` (re-accepting Stage 1 replaces them). Pairs are no longer dependent on dates existing.
- **Publish gate:** Stage 1 accepted + at least one slot/pair + topic count ≤ `topic_target`. Stage 2 acceptance and dates are **not** required to publish.
- **Public home:** a published sprint whose slots are not all dated renders a "Topics assigned — dates to be announced" view (presenter → topic cards, brief dialog, no timetable grid). Once Stage 2 is accepted and every slot has a date, the same published sprint upgrades to the timed timetable automatically (no re-publish).
- **Date edits** (generate/add/remove dates) clear `presentation_date` and `completed_at` on the existing slots (keeping the Stage 1 topic→presenter pairs) and clear Stage 2 acceptance (ADR-007).
- **Archive** requires every slot to be dated (Stage 2 accepted) and completed.
- **Up next** is only revealed when the current and candidate next sprints are fully timed.
- Step flow: creating a sprint lands on its Topic Bank; accepting Stage 1 lands on Sprint Dates for that sprint; accepting Stage 2 lands on Lifecycle for that sprint.

**Alternatives considered:**
- Requiring dates/Stage 2 before publish (previous rule): rejected by owner — locks dates in before the sprint starts.
- Publishing with blank dates forever (Option 2): rejected — the timed timetable still requires dates; Option 1 shows topics TBA until dates exist.

**Consequences:** Dates remain optional at publish time; Stage 2/dates can be added later while published. `check:ui` covers the topics-TBA publish path.
