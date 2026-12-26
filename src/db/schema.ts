import { pgTable, pgEnum, text, timestamp, jsonb, integer, date, uuid, unique } from 'drizzle-orm/pg-core';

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
  position: integer('position'),
  created_at: timestamp('created_at', { mode: 'string' }),
  updated_at: timestamp('updated_at', { mode: 'string' }),
  removed_at: timestamp('removed_at', { mode: 'string' }),
});

// ---------------------------------------------------------------------------
// slots (one talk <-> date; archive snapshot columns)
export const slots = pgTable('slots', {
  id: uuid('id').defaultRandom().primaryKey(),
  sprint_id: uuid('sprint_id').notNull().references(() => sprints.id, { onDelete: 'cascade' }),
  topic_id: uuid('topic_id').notNull().references(() => topics.id, { onDelete: 'cascade' }),
  presenter_id: uuid('presenter_id').notNull().references(() => presenters.id, { onDelete: 'cascade' }),
  presentation_date: date('presentation_date'),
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