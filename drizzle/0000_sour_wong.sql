CREATE TYPE "public"."status" AS ENUM('draft', 'published', 'archived');--> statement-breakpoint
CREATE TABLE "admin_login_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"window_start" timestamp NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_attempt_at" timestamp,
	CONSTRAINT "admin_login_attempts_key_window_start_unique" UNIQUE("key","window_start")
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor" text NOT NULL,
	"action" text NOT NULL,
	"sprint_id" uuid,
	"payload" jsonb,
	"created_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "draw_drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sprint_id" uuid NOT NULL,
	"stage" text NOT NULL,
	"payload" jsonb NOT NULL,
	"updated_at" timestamp,
	CONSTRAINT "draw_drafts_sprint_id_stage_unique" UNIQUE("sprint_id","stage")
);
--> statement-breakpoint
CREATE TABLE "presenters" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp,
	"removed_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "site_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"course_title" text NOT NULL,
	"timezone" text DEFAULT 'Africa/Lagos' NOT NULL,
	"active_weekdays" text NOT NULL,
	"reveal_lead_days" integer,
	"updated_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "slots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sprint_id" uuid NOT NULL,
	"topic_id" uuid NOT NULL,
	"presenter_id" uuid NOT NULL,
	"presentation_date" date,
	"completed_at" timestamp,
	"created_at" timestamp,
	"updated_at" timestamp,
	"presenter_name_snapshot" text,
	"topic_title_snapshot" text,
	"topic_description_snapshot" text,
	"discipline_snapshot" text
);
--> statement-breakpoint
CREATE TABLE "sprint_dates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sprint_id" uuid NOT NULL,
	"date" date NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "sprint_dates_sprint_id_date_unique" UNIQUE("sprint_id","date")
);
--> statement-breakpoint
CREATE TABLE "sprints" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"status" "status" DEFAULT 'draft' NOT NULL,
	"start_date" date,
	"end_date" date,
	"topic_target" integer,
	"created_at" timestamp,
	"updated_at" timestamp,
	"published_at" timestamp,
	"archived_at" timestamp,
	"removed_at" timestamp,
	"draw_topic_accepted_at" timestamp,
	"draw_date_accepted_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "topics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sprint_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"discipline" text NOT NULL,
	"position" integer,
	"created_at" timestamp,
	"updated_at" timestamp,
	"removed_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_sprint_id_sprints_id_fk" FOREIGN KEY ("sprint_id") REFERENCES "public"."sprints"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "draw_drafts" ADD CONSTRAINT "draw_drafts_sprint_id_sprints_id_fk" FOREIGN KEY ("sprint_id") REFERENCES "public"."sprints"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "slots" ADD CONSTRAINT "slots_sprint_id_sprints_id_fk" FOREIGN KEY ("sprint_id") REFERENCES "public"."sprints"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "slots" ADD CONSTRAINT "slots_topic_id_topics_id_fk" FOREIGN KEY ("topic_id") REFERENCES "public"."topics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "slots" ADD CONSTRAINT "slots_presenter_id_presenters_id_fk" FOREIGN KEY ("presenter_id") REFERENCES "public"."presenters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprint_dates" ADD CONSTRAINT "sprint_dates_sprint_id_sprints_id_fk" FOREIGN KEY ("sprint_id") REFERENCES "public"."sprints"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "topics" ADD CONSTRAINT "topics_sprint_id_sprints_id_fk" FOREIGN KEY ("sprint_id") REFERENCES "public"."sprints"("id") ON DELETE cascade ON UPDATE no action;