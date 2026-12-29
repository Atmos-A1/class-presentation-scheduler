import { sql } from 'drizzle-orm';
import { pgTable, pgEnum, text, timestamp, jsonb, integer, date, uuid, unique, uniqueIndex, index, check } from 'drizzle-orm/pg-core';

// enum types
export const sprintStatusEnum = pgEnum('status', ['draft', 'published', 'archived']);

// ---------------------------------------------------------------------------
// site_settings (singleton row)
export const site_settings = pgTable('site_settings', {
  id: uuid('id').defaultRandom().primaryKey(),
  course_title: text('course_title').notNull(),
  timezone: text('timezone').notNull().default('Africa/Lagos'),
  active_weekdays: text('active_weekdays').notNull(), // e.g. "Mon,Tue,Wed,Thu,Fri"
  reveal_lead_days: integer('reveal_lead_days'),
  updated_at: timestamp('updated_at', { mode: 'string' }),
});

// ---------------------------------------------------------------------------
// presenters
export const presenters = pgTable('presenters', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  created_at: timestamp('created_at', { mode: 'string' }),
  removed_at: timestamp('removed_at', { mode: 'string' }),
});

// ---------------------------------------------------------------------------
// sprints
export const sprints = pgTable('sprints', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  status: sprintStatusEnum('status').notNull().default('draft'),
  start_date: date('start_date'),
  end_date: date('end_date'),
  topic_target: integer('topic_target'),
  date_window_start: date('date_window_start'),
  date_window_end: date('date_window_end'),
  created_at: timestamp('created_at', { mode: 'string' }),
  updated_at: timestamp('updated_at', { mode: 'string' }),
  published_at: timestamp('published_at', { mode: 'string' }),
  archived_at: timestamp('archived_at', { mode: 'string' }),
  removed_at: timestamp('removed_at', { mode: 'string' }),
  draw_topic_accepted_at: timestamp('draw_topic_accepted_at', { mode: 'string' }),
  draw_date_accepted_at: timestamp('draw_date_accepted_at', { mode: 'string' }),
});

// ---------------------------------------------------------------------------
// sprint_dates (editable date list) — unique (sprint_id, date)
export const sprint_dates = pgTable('sprint_dates', {
  id: uuid('id').defaultRandom().primaryKey(),
  sprint_id: uuid('sprint_id').notNull().references(() => sprints.id, { onDelete: 'cascade' }),
  date: date('date').notNull(),
  position: integer('position').notNull(),
}, (t) => ({
  sprintDateUnique: unique().on(t.sprint_id, t.date),
}));

// ---------------------------------------------------------------------------
// topics (per-sprint bank)
export const topics = pgTable('topics', {
  id: uuid('id').defaultRandom().primaryKey(),
  sprint_id: uuid('sprint_id').notNull().references(() => sprints.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  description: text('description').notNull(),
  discipline: text('discipline').notNull(), // one of 8 fixed values
  area: text('area'),
  concept: text('concept'),
  product_link: text('product_link'),
  context: text('context'),
  position: integer('position'),
  created_at: timestamp('created_at', { mode: 'string' }),
  updated_at: timestamp('updated_at', { mode: 'string' }),
  removed_at: timestamp('removed_at', { mode: 'string' }),
}, (t) => ({
  activeTitleUnique: uniqueIndex('topics_sprint_active_title_unique')
    .on(t.sprint_id, sql`lower(${t.title})`)
    .where(sql`${t.removed_at} is null`),
  areaValid: check(
    'topics_area_valid',
    sql`${t.area} is null or ${t.area} in (
      'Software Requirements', 'Software Architecture', 'Software Design',
      'Software Construction', 'Software Testing', 'Software Engineering Operations',
      'Software Maintenance', 'Software Configuration Management', 'Software Engineering Management',
      'Software Engineering Process', 'Software Engineering Models and Methods', 'Software Quality',
      'Software Security', 'Software Engineering Professional Practice', 'Software Engineering Economics',
      'Computing Foundations', 'Mathematical Foundations', 'Engineering Foundations',
      'Behavioural Psychology', 'Building in Nigeria'
    )`,
  ),
}));

// ---------------------------------------------------------------------------
// slots (one talk <-> date; archive snapshot columns)
export const slots = pgTable('slots', {
  id: uuid('id').defaultRandom().primaryKey(),
  sprint_id: uuid('sprint_id').notNull().references(() => sprints.id, { onDelete: 'cascade' }),
  topic_id: uuid('topic_id').notNull().references(() => topics.id, { onDelete: 'cascade' }),
  presenter_id: uuid('presenter_id').notNull().references(() => presenters.id, { onDelete: 'cascade' }),
  presentation_date: date('presentation_date'),
  position: integer('position'),
  completed_at: timestamp('completed_at', { mode: 'string' }),
  created_at: timestamp('created_at', { mode: 'string' }),
  updated_at: timestamp('updated_at', { mode: 'string' }),
  // Archive snapshot columns (populated on archive; read only from these)
  presenter_name_snapshot: text('presenter_name_snapshot'),
  topic_title_snapshot: text('topic_title_snapshot'),
  topic_description_snapshot: text('topic_description_snapshot'),
  discipline_snapshot: text('discipline_snapshot'),
});

// ---------------------------------------------------------------------------
// draw_drafts (two-stage draw in progress)
export const draw_drafts = pgTable('draw_drafts', {
  id: uuid('id').defaultRandom().primaryKey(),
  sprint_id: uuid('sprint_id').notNull().references(() => sprints.id, { onDelete: 'cascade' }),
  stage: text('stage').notNull(),
  payload: jsonb('payload').notNull(),
  updated_at: timestamp('updated_at', { mode: 'string' }),
}, (t) => ({
  sprintStageUnique: unique().on(t.sprint_id, t.stage),
}));

// ---------------------------------------------------------------------------
// audit_log (records all mutating actions)
export const audit_log = pgTable('audit_log', {
  id: uuid('id').defaultRandom().primaryKey(),
  actor: text('actor').notNull(), // e.g. 'owner'
  action: text('action').notNull(), // e.g. 'publish', 'archive', 'reopen', 'remove'
  sprint_id: uuid('sprint_id').references(() => sprints.id, { onDelete: 'set null' }),
  payload: jsonb('payload'),
  created_at: timestamp('created_at', { mode: 'string' }),
});

// ---------------------------------------------------------------------------
// admin_login_attempts (DB-backed rate limit)
export const admin_login_attempts = pgTable('admin_login_attempts', {
  id: uuid('id').defaultRandom().primaryKey(),
  key: text('key').notNull(), // IP hash string
  window_start: timestamp('window_start', { mode: 'string' }).notNull(),
  attempts: integer('attempts').notNull().default(0),
  last_attempt_at: timestamp('last_attempt_at', { mode: 'string' }),
}, (t) => ({
  keyWindowUnique: unique().on(t.key, t.window_start),
}));

// ---------------------------------------------------------------------------
// Topic generation rotation (singleton row id = 1)
export const topic_generation_state = pgTable('topic_generation_state', {
  id: integer('id').primaryKey().default(1),
  swebok_weight: integer('swebok_weight').notNull().default(0),
  psychology_weight: integer('psychology_weight').notNull().default(0),
  nigeria_weight: integer('nigeria_weight').notNull().default(0),
  swebok_cursor: integer('swebok_cursor').notNull().default(0),
  psychology_cursor: integer('psychology_cursor').notNull().default(0),
  nigeria_cursor: integer('nigeria_cursor').notNull().default(0),
  angle_cursor: integer('angle_cursor').notNull().default(0),
  updated_at: timestamp('updated_at', { mode: 'string' }).notNull(),
});

// ---------------------------------------------------------------------------
// Global public holidays (no presentations on these dates)
export const public_holidays = pgTable('public_holidays', {
  id: uuid('id').defaultRandom().primaryKey(),
  date: date('date').notNull(),
  name: text('name').notNull(),
  created_at: timestamp('created_at', { mode: 'string' }).notNull(),
}, (t) => ({
  dateUnique: unique('public_holidays_date_unique').on(t.date),
}));

// ---------------------------------------------------------------------------
// Usage logs: anonymous events and daily aggregates (no identifiers)
export const usage_events = pgTable('usage_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  kind: text('kind').notNull(),
  path: text('path').notNull(),
  label: text('label').notNull().default(''),
  duration_ms: integer('duration_ms'),
  created_at: timestamp('created_at', { mode: 'string' }).notNull(),
}, (t) => ({
  createdAtIdx: index('usage_events_created_at_idx').on(t.created_at),
}));

export const usage_daily = pgTable('usage_daily', {
  id: uuid('id').defaultRandom().primaryKey(),
  day: date('day').notNull(),
  kind: text('kind').notNull(),
  path: text('path').notNull(),
  label: text('label').notNull().default(''),
  event_count: integer('event_count').notNull().default(0),
  total_duration_ms: integer('total_duration_ms').notNull().default(0),
  updated_at: timestamp('updated_at', { mode: 'string' }).notNull(),
}, (t) => ({
  dailyUnique: unique().on(t.day, t.kind, t.path, t.label),
}));