# M5 Deployment Evidence (2026-12-26)

## Targets
- **Production URL:** https://class-presentation-scheduler-inception-projects1.vercel.app
- **Vercel:** team `InceptionProjects` (`team_XcXPLBd7cn2ThOEpEGcAJNlv`), project `class-presentation-scheduler` (`prj_BZsPLucNBkiebeYiCuk3kAfZ3gOw`), framework Next.js 16, production branch `main`, deployment `dpl_FkoGPwKGR81GAXwrCga6LFpVYSqg` (`READY`).
- **Git:** https://github.com/Atmos-A1/class-presentation-scheduler (public, commit `7f9e5a3` — first commit, no `.env` or secrets tracked).
- **Database:** existing Supabase `class-presentation-scheduler` (ref `tmlgwctkuksqhzrcjeol`, eu-west-1); empty except `site_settings` (ADR-009). No migration needed.

## Environment variables (Vercel, production/preview/development)
`DATABASE_URL` (sensitive), `ADMIN_PASSPHRASE_HASH` (sensitive, freshly generated strong owner passphrase), `ADMIN_SESSION_SECRET` (sensitive, fresh 256-bit secret), `DEEPSEEK_API_KEY` (sensitive), `DEEPSEEK_MODEL=deepseek-chat` (plain). None committed to git or printed in docs.

## Verification
- `GET /` → 200: canonical course title "Intermediate Software Engineering", "Nothing on the grid yet.", no Colophon / grid guides / ruler.
- `GET /archive` → 200; `GET /favicon.ico` → 200; `GET /icon.svg` → 200.
- `GET /admin` → 307 to `/admin/login?from=%2Fadmin`; `GET /admin/login` → 200.
- Vercel runtime errors: **none**.
- Production admin login with the generated passphrase → `/admin` dashboard, 9 nav links, 0 console errors.
- Vercel SSO protection disabled on the project so the public site is publicly reachable (admin remains protected by app auth + proxy).

## Notes
- Vercel functions region `iad1` (project default on Hobby); Supabase is eu-west-1 — latency is acceptable for current scale, can move to `lhr1` on a paid plan.
- Backups/restore and secret rotation documented in `runs/runbook.md`.
