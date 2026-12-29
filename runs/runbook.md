# Runbook — Class Presentation Scheduler (M5)

## Environment

Required (see `.env.example`):
- `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`
- `DATABASE_URL` (transaction pooler, port 6543) — all server actions and cached public reads
- `ADMIN_PASSPHRASE_HASH` (scrypt hash of owner passphrase; generate with `node scripts/hash-passphrase.cjs "<passphrase>"`)
- `ADMIN_SESSION_SECRET` (HMAC signing secret, >= 32 chars)
- `DEEPSEEK_API_KEY` / `DEEPSEEK_MODEL` (optional; enables AI topic generation and draws; without it the UI falls back to local balanced/random draws and manual topic entry)

Keep every `.env` value double-quoted; a missing closing quote corrupts the next variable when Node/Next loads the file.

## Local dev
```
npm install
cp .env.example .env   # fill in secrets
npm run dev             # http://localhost:3000
```

## Database (Supabase)
- Project ref: `tmlgwctkuksqhzrcjeol` (eu-west-1)
- Schema applied via migrations (`initial_schema` 9 tables + status enum + FKs; `add_fk_indexes`).
- Seed: `site_settings` singleton (course title, `Africa/Lagos`, Mon–Fri, `reveal_lead_days=3`). Production starts with no sprints/presenters/topics (ADR-009).
- RLS: enabled on all 9 tables, deny-by-default (service role bypasses). No public policies by design (ADR-003).
- To re-apply locally: `npm run db:setup` (requires `DATABASE_URL`).

## Build / verify
```
npm run typecheck   # tsc --noEmit
npm run lint        # eslint
npm run build       # next build
npm test            # vitest unit tests
npm run check:ui    # Playwright DB-backed E2E (needs built preview on :3100)
```
Restart preview after rebuild:
```
npm run build
(nohup npm run start -- -p 3100 > /tmp/opencode/preview.log 2>&1 &)
npm run check:ui
```
`check:ui` logs in with the dev passphrase from `.env` (`admin123` in local dev), creates uniquely named E2E rows, exercises the full admin + public lifecycle, then removes the rows and restores the original course title in `finally`. Do not run it against a production database with real data you care about (it temporarily changes the course title and creates/deletes E2E rows).

## Security model
- `src/proxy.ts` guards `/admin/*`: verifies the HMAC-SHA256 signed `c2_session` cookie (`nonce.expires.signature`) and refreshes the 12h sliding cookie on activity; invalid/missing sessions redirect to `/admin/login?from=...`.
- Every server action (`src/actions/*.ts`, all pages use `"use server"`) calls `requireAdmin()` which re-verifies the signed cookie; read helpers exported from action files are guarded too.
- Login uses scrypt (n=16384, r=8, p=1, dkLen=32) + timing-safe compare; DB-backed rate limit allows 5 failures per 15 min per hashed client IP, cleared on success (`admin_login_attempts`).
- Cookies are `HttpOnly`, `SameSite=Lax`, `Secure` in production.
- Public reads use `buildPublicSchedule()` (`"use cache"`, `cacheLife("minutes")`, tag `public-schedule`); every mutation calls `updateTag("public-schedule")` in the same request (ADR-008).

## Admin flow
1. `/admin/login` — passphrase → signed session cookie → `/admin` dashboard.
2. `/admin/settings` — course title, IANA timezone, active weekdays, reveal lead days.
3. `/admin/roster` — add/rename/remove presenters (removal blocked when assigned to active/non-archived slots).
4. `/admin/sprints` / `/admin/sprints/new` — create draft sprint (`name`, `topic_target`, date range); submitting lands on its Topic Bank (`/admin/topics?sprint=<id>`). Remove (soft on non-draft / hard delete on draft, with in-page confirm); restore.
5. `/admin/sprint-dates` — generate weekday dates from range, add/remove individual dates. Editing dates clears Stage 2 acceptance (`draw_date_accepted_at`, date draft) and clears `presentation_date`/`completed_at` on slots while keeping the Stage 1 topic→presenter pairs (ADR-007, ADR-016).
6. `/admin/topics` — add topics manually, copy from a past sprint (Merge skips exact duplicate titles; Replace confirms then soft-clears the target bank; blocked once Stage 1 is accepted), or generate drafts with DeepSeek → review/save/discard → saved bank; remove soft.
7. `/admin/stage-1` — run balanced topic→presenter draw (1–2 topics per presenter); accept persists drawn pairs in `draw_drafts` (`stage='topic'`) and creates undated slot rows, then lands on Sprint Dates for that sprint. No dates are needed before accepting Stage 1.
8. `/admin/stage-2` — assign each accepted pair to exactly one date (counts must match); accept rewrites dated slots and `draw_drafts` (`stage='date'`) and lands on Lifecycle for that sprint. Works on draft or published sprints. After Stage 2 accept, Manual override can swap topics between two slots or move a pair to another date (swapping dates with that slot), re-validating balance, pair/date counts and one presenter per date, updating both draw drafts and logging `stage2.override`.
9. `/admin/sprint-lifecycle` — publish (gated; topics-only is allowed before dates), unpublish→draft, mark/undo slot completion (undo guarded by confirm while current), archive (all slots dated + completed, snapshot columns in one transaction), reopen→published (confirm).

## Publish gate
Stage 1 accepted + at least one slot/pair + topic count ≤ `topic_target` (ADR-016). Stage 2/dates are not required to publish: a published sprint with undated slots shows "Topics assigned — dates to be announced" publicly, then upgrades to the timed timetable once Stage 2 is accepted and every slot has a date. Archiving still requires every slot dated and completed.

## Archive / snapshots
Archiving requires all slots completed; writes `presenter_name_snapshot`, `topic_title_snapshot`, `topic_description_snapshot`, `discipline_snapshot` on `slots` in the same transaction as setting status `archived`. Archive pages read snapshots only (never live joins). Archived sprints reject edits; reopen returns them to `published`.

## Audit log
All mutating actions write `audit_log` best-effort (never fails the primary action). `audit_log.sprint_id` is nulled when a draft sprint is hard-deleted.

## Known limitations
- Deployed to Vercel: https://orionpresentations.vercel.app (see `runs/m5-deployment.md`). No custom domain configured.
- DeepSeek generation path requires outbound network + valid key (`DEEPSEEK_API_KEY` / `DEEPSEEK_MODEL`; configured in local `.env`, must be set in hosting env on deploy); local manual entry and local balanced/random draws work without it.

## Backups, restore & monitoring (Vercel + Supabase)
- **Database backups:** Supabase project `class-presentation-scheduler` (ref `tmlgwctkuksqhzrcjeol`, eu-west-1). Confirm Supabase scheduled/PITR backups are enabled for the project. Before any destructive migration, dump through the libpq service `cps_direct` (direct non-pooler connection; password in `~/.pgpass`, service in `~/.pg_service.conf`, both mode 600) to a directory outside the repo:
  ```bash
  set -euo pipefail
  umask 077
  backup_dir="$HOME/backups/class-presentation-scheduler"
  install -d -m 700 "$backup_dir"
  pg_dump --dbname="service=cps_direct" --format=custom --no-owner \
    --file="$backup_dir/backup-$(date +%Y%m%dT%H%M%S).dump"
  ```
  Never put the URL in argv or output. `--no-owner` omits ownership; grants stay in the dump (`--no-privileges` is not used).
- **Restore loses later writes:** take a safety dump of current production first and record the cutoff before restoring.
- **Restore:** restore into the scratch service `cps_restore` first, which needs every role named in the dump:
  ```bash
  pg_restore --dbname="service=cps_restore" --clean --if-exists --no-owner \
    --exit-on-error "$backup_dir/backup-YYYYMMDDTHHMMSS.dump"
  ```
  Verify row counts for the 9 tables, the single `site_settings` row, `relrowsecurity = true` on all 9 tables, policy/ownership/grant parity, service-role access, and denial for a non-bypass client role. RLS is deny-by-default on all 9 tables; app writes use the service-role connection only from server actions. Only then restore production with approval.
- **Secret rotation:** `ADMIN_SESSION_SECRET`, `ADMIN_PASSPHRASE_HASH` (generate with `node scripts/hash-passphrase.cjs "<phrase>"`), `DATABASE_URL`, `DEEPSEEK_API_KEY` live as Vercel project environment variables (`production`, `preview`, `development`). Rotate in Vercel → Project Settings → Environment Variables, then redeploy.
- **Monitoring:** Vercel → Project → Observability / Runtime Logs for server-action and SSR errors (Hobby retains 1h of runtime logs); check `get_runtime_errors` via Vercel MCP after deploys. `GET /api/health` → `{"ok":true}` is a DB-free liveness probe for an external uptime monitor (5-min ping also keeps the Hobby function warm). Production smoke test: `GET /` (empty state or published schedule), `GET /archive`, `GET /admin` (307 → `/admin/login?from=%2Fadmin`), `GET /favicon.ico` (200), no console errors, no `/preview/*` routes.
