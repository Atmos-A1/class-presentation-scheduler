-- seed.sql: Initialize database with core data for M2
-- Run after migration: psql "$DATABASE_URL" -f drizzle/seed.sql

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Insert default site settings (singleton)
INSERT INTO site_settings (id, course_title, timezone, active_weekdays, reveal_lead_days, updated_at)
VALUES (
  gen_random_uuid(),
  'Intermediate Software Engineering',
  'Africa/Lagos',
  'Mon,Tue,Wed,Thu,Fri',
  3,
  now()
) ON CONFLICT (id) DO NOTHING;

-- Presenters table is empty; owner adds via admin UI
-- No rows inserted; owner manages presenters through the admin UI

-- Sprints table is empty; owner creates first sprint via admin UI
-- No rows inserted; production starts with zero sprints

-- sprint_dates is empty; dates are generated/edited per sprint
-- No rows inserted

-- Topics table is empty; owner builds the topic bank
-- No rows inserted; start empty, add manually or via DeepSeek generate

-- Slots table is empty; created during Stage 2 draw
-- No rows inserted

-- draw_drafts table is empty; no draws in progress
-- No rows inserted

-- audit_log table is empty; records mutating actions
-- No rows inserted (populated by app logic)

-- admin_login_attempts table is empty; rate-limit counter
-- No rows inserted (populated by login attempts)

-- Notes:
-- - All UUIDs use the uuid-ossp extension.
-- - RLS policies must be enabled separately (see migration head).
-- - Production starts empty: owner configures settings, creates presenters, and adds sprints.