-- RLS Policies for all tables
-- Run after migration and seed: psql "$DATABASE_URL" -f drizzle/rls-policies.sql

-- Enable RLS on all tables (must be done by superuser)
ALTER TABLE site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE presenters ENABLE ROW LEVEL SECURITY;
ALTER TABLE sprints ENABLE ROW LEVEL SECURITY;
ALTER TABLE sprint_dates ENABLE ROW LEVEL SECURITY;
ALTER TABLE topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE draw_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_login_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE topic_generation_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage_daily ENABLE ROW LEVEL SECURITY;
ALTER TABLE public_holidays ENABLE ROW LEVEL SECURITY;

-- deny-by-default: no policies for anon/authenticated
-- All access goes through service-role connection
-- The following policies ensure even the authenticated role cannot read/write
-- (service-role bypasses RLS entirely)

-- site_settings: only service-role can access (singleton row)
-- CREATE POLICY "service_role_only_site_settings" ON site_settings
--   FOR ALL USING (false);

-- presenters: service-role only
-- CREATE POLICY "service_role_only_presenters" ON presenters
--   FOR ALL USING (false);

-- sprints: service-role only
-- CREATE POLICY "service_role_only_sprints" ON sprints
--   FOR ALL USING (false);

-- sprint_dates: service-role only
-- CREATE POLICY "service_role_only_sprint_dates" ON sprint_dates
--   FOR ALL USING (false);

-- topics: service-role only
-- CREATE POLICY "service_role_only_topics" ON topics
--   FOR ALL USING (false);

-- slots: service-role only
-- CREATE POLICY "service_role_only_slots" ON slots
--   FOR ALL USING (false);

-- draw_drafts: service-role only
-- CREATE POLICY "service_role_only_draw_drafts" ON draw_drafts
--   FOR ALL USING (false);

-- audit_log: service-role only
-- CREATE POLICY "service_role_only_audit_log" ON audit_log
--   FOR ALL USING (false);

-- admin_login_attempts: service-role only
-- CREATE POLICY "service_role_only_admin_login_attempts" ON admin_login_attempts
--   FOR ALL USING (false);

-- Note: In production, these restrictive policies are correct because
-- all data access goes through server-side server actions / server components
-- using the Supabase service-role key, which bypasses RLS entirely.
-- These policies are here as a defense-in-depth measure and to ensure
-- that even if someone connects via anon/authenticated, no data is exposed.

-- When admin UI is built, row-level policies can be added that allow the owner
-- (authenticated via passphrase session) to perform CRUD on their own data,
-- but for M2 the service-role-only approach is the simplest and most secure.