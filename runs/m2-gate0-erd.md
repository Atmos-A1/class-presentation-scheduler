# M2 Gate 0 — ERD / Domain Model

## Table Design (snake_case, UUID PKs)

### `site_settings` (singleton row)

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | PK, default `gen_random_uuid()` | Singleton identifier |
| `course_title` | `text` | `not null` | e.g. "Intermediate Software Engineering" |
| `timezone` | `text` | `not null` | default `'Africa/Lagos'` |
| `active_weekdays` | `text` | not null | ISO Mon–Fri (e.g. `"Mon,Tue,Wed,Thu,Fri"`) |
| `reveal_lead_days` | `int` | `not null` `check (>=0)` | default `3` |
| `updated_at` | `timestamptz` | not null | auto-updated |

### `presenters`

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | PK, default `gen_random_uuid()` |  |
| `name` | `text` | `not null` `check (trim(length > 0))` | trimmed non-empty |
| `created_at` | `timestamptz` | not null |  |
| `removed_at` | `timestamptz` | null | soft removal |

### `sprints`

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | PK, default `gen_random_uuid()` |  |
| `name` | `text` | `not null` | editable, default suggestion `"Sprint N"` |
| `status` | `text` | `check (value in ('draft','published','archived'))` | default `'draft'` |
| `start_date` | `date` |  |  |
| `end_date` | `date` | `check (end >= start)` |  |
| `topic_target` | `int` | `not null` `check (>0)` | default `30` |
| `created_at` | `timestamptz` | not null |  |
| `updated_at` | `timestamptz` | not null |  |
| `published_at` | `timestamptz` | null |  |
| `archived_at` | `timestamptz` | null |  |
| `removed_at` | `timestamptz` | null | soft remove |
| `draw_topic_accepted_at` | `timestamptz` | null |  |
| `draw_date_accepted_at` | `timestamptz` | null |  |

### `sprint_dates` (editable date list)

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | PK, default `gen_random_uuid()` |  |
| `sprint_id` | `uuid` | FK cascade → `sprints.id` |  |
| `date` | `date` | not null |  |
| `position` | `int` | not null | ordering, unique per sprint |
| **Unique** | | `(sprint_id, date)` | one row per date per sprint |

### `topics` (per-sprint bank)

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | PK, default `gen_random_uuid()` |  |
| `sprint_id` | `uuid` | FK cascade → `sprints.id` |  |
| `title` | `text` | `not null` |  |
| `description` | `text` | `not null` |  |
| `discipline` | `text` | `check (value in (...8 fixed...))` | the 8 disciplines |
| `position` | `int` |  |  |
| `created_at` | `timestamptz` | not null |  |
| `updated_at` | `timestamptz` | not null |  |
| `removed_at` | `timestamptz` | null | where needed to preserve accepted/archived references; hard-delete allowed when unused in draft |
| **Unique** | | `(sprint_id, lower(title))` `where removed_at is null` | duplicate-title handling for merge |

### `slots` (one talk <-> date; archive snapshot columns)

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | PK, default `gen_random_uuid()` |  |
| `sprint_id` | `uuid` | FK cascade → `sprints.id` |  |
| `topic_id` | `uuid` | FK cascade → `topics.id` |  |
| `presenter_id` | `uuid` | FK cascade → `presenters.id` |  |
| `presentation_date` | `date` | null until Stage 2 accept |  |
| `completed_at` | `timestamptz` | null |  |
| `created_at` | `timestamptz` | not null |  |
| `updated_at` | `timestamptz` | not null |  |
| **Snapshot columns** (populated on archive) | | | |
| `presenter_name_snapshot` | `text` |  | frozen presenter name |
| `topic_title_snapshot` | `text` |  | frozen topic title |
| `topic_description_snapshot` | `text` |  | frozen topic description |
| `discipline_snapshot` | `text` |  | frozen discipline |

**Constraints:**
- Unique `(sprint_id, topic_id)`
- Unique `(sprint_id, presentation_date)` where date not null
- Unique `(sprint_id, presenter_id, presentation_date)` where date not null

### `draw_drafts` (two-stage draw in progress)

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | PK, default `gen_random_uuid()` |  |
| `sprint_id` | `uuid` | FK cascade → `sprints.id` |  |
| `stage` | `text` | `check (value in ('topic','date'))` |  |
| `payload` | `jsonb` | not null | draw-specific data (pairs for topic, assignments for date) |
| `updated_at` | `timestamptz` | not null |  |
| **Unique** | | `(sprint_id, stage)` | one draft per stage per sprint |

### `audit_log` (records all mutating actions)

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | PK, default `gen_random_uuid()` |  |
| `actor` | `text` | not null | e.g. `'owner'` |
| `action` | `text` | not null | e.g. `'publish'`, `'override'`, `'archive'`, `'reopen'`, `'remove'` |
| `sprint_id` | `uuid` | null | FK → `sprints.id` (null for global actions) |
| `payload` | `jsonb` |  | override details, old/new values |
| `created_at` | `timestamptz` | not null |  |

### `admin_login_attempts` (DB-backed rate limit)

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | PK, default `gen_random_uuid()` |  |
| `key` | `text` | not null | IP hash string, e.g. `'192.168.1.42'` |
| `window_start` | `timestamptz` | not null | start of 15-min window |
| `attempts` | `int` | not null `default 0` |  |
| `last_attempt_at` | `timestamptz` |  |  |
| **Unique** | | `(key, window_start)` | one row per IP per window |

## RLS Policy (deny-by-default)

- **Every table:** RLS enabled.
- **Revoke:** `anon`, `authenticated` grants on all tables.
- **Service-role only:** All mutations and reads go through Supabase service-role connection; never shipped to browser.
- **Tests:** DB asserts `anon cannot select/insert/update/delete` on any table.

## Domain Rules (from locked register)

- **Owner model:** Single owner; no public accounts/email/notifications.
- **Two-stage draw:** Stage 1 → topic→presenter balanced allocation; Stage 2 → pair→date randomization.
- **Publish gate:** Both draws accepted + all slots valid.
- **Auto-archive:** When all slots done.
- **Undo after archive:** Reopen with confirmation; returns to published/current.
- **Removal:** Soft-remove published/archived; hard-delete drafts only.
- **Unpublish:** Returns to Draft.
- **Current / Up next:** Earliest published active rule.
- **Date edits invalidate Stage 2 only.**
- **Archived snapshot:** Frozen read, never live joins.