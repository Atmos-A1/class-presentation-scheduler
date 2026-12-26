# M5 Deployment Evidence (2026-12-26)

## Targets
- **Production URL:** https://orionpresentations.vercel.app
- **Vercel:** team `InceptionProjects` (`team_XcXPLBd7cn2ThOEpEGcAJNlv`), project `class-presentation-scheduler` (`prj_BZsPLucNBkiebeYiCuk3kAfZ3gOw`), framework Next.js 16, production branch `main`; production domain `orionpresentations.vercel.app` added at project level so it follows every production deployment; functions pinned to `lhr1` (London, same region as Supabase `eu-west-1`).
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
- **Intermittent "server took too long to respond" diagnosis (2026-12-26):** production was reachable and fast from 8+ international vantage points (check-host.net, 200 in 0.3-0.7 s) and runtime errors were zero. The slow path reproduced locally was the **first request after a deploy/idle cold start** (`/admin/login` TTFB 10.2 s on the first hit, ~0.5 s after warm). Mitigations applied: functions moved from `iad1` (US) to `lhr1` (London) next to the DB; postgres client now has `connect_timeout: 10`, `idle_timeout: 20`, `max: 3` so a pooler stall fails fast instead of hanging; added `/api/health` (no DB) for uptime monitors; `orionpresentations.vercel.app` is a project domain that tracks production deployments. On Vercel Hobby functions still scale to zero when idle — an external uptime pinger (5-minute interval) against `/api/health` keeps an instance warm, or upgrade to Pro for `minInstances`.
- Backups/restore and secret rotation documented in `runs/runbook.md`.
