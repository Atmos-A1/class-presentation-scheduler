CREATE TABLE "topic_generation_state" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"swebok_weight" integer DEFAULT 0 NOT NULL,
	"psychology_weight" integer DEFAULT 0 NOT NULL,
	"nigeria_weight" integer DEFAULT 0 NOT NULL,
	"swebok_cursor" integer DEFAULT 0 NOT NULL,
	"psychology_cursor" integer DEFAULT 0 NOT NULL,
	"nigeria_cursor" integer DEFAULT 0 NOT NULL,
	"angle_cursor" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usage_daily" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"day" date NOT NULL,
	"kind" text NOT NULL,
	"path" text NOT NULL,
	"label" text DEFAULT '' NOT NULL,
	"event_count" integer DEFAULT 0 NOT NULL,
	"total_duration_ms" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp NOT NULL,
	CONSTRAINT "usage_daily_day_kind_path_label_unique" UNIQUE("day","kind","path","label")
);
--> statement-breakpoint
CREATE TABLE "usage_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"path" text NOT NULL,
	"label" text DEFAULT '' NOT NULL,
	"duration_ms" integer,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
ALTER TABLE "topics" ADD COLUMN "area" text;--> statement-breakpoint
ALTER TABLE "topics" ADD COLUMN "concept" text;--> statement-breakpoint
ALTER TABLE "topics" ADD COLUMN "product_link" text;--> statement-breakpoint
ALTER TABLE "topics" ADD COLUMN "context" text;--> statement-breakpoint
CREATE INDEX "usage_events_created_at_idx" ON "usage_events" USING btree ("created_at");--> statement-breakpoint
-- Pre-flight: soft-remove later case-insensitive duplicate active titles per
-- sprint so the unique index below cannot abort on pre-existing duplicates.
UPDATE "topics" t SET "removed_at" = now(), "updated_at" = now()
WHERE t."id" IN (
  SELECT "id" FROM (
    SELECT "id", row_number() OVER (
      PARTITION BY "sprint_id", lower("title") ORDER BY "created_at", "id"
    ) AS rn FROM "topics" WHERE "removed_at" IS NULL
  ) dupes WHERE dupes.rn > 1
);
--> statement-breakpoint
CREATE UNIQUE INDEX "topics_sprint_active_title_unique" ON "topics" USING btree ("sprint_id",lower("title")) WHERE "topics"."removed_at" is null;--> statement-breakpoint
ALTER TABLE "topics" ADD CONSTRAINT "topics_area_valid" CHECK ("topics"."area" is null or "topics"."area" in (
      'Software Requirements', 'Software Architecture', 'Software Design',
      'Software Construction', 'Software Testing', 'Software Engineering Operations',
      'Software Maintenance', 'Software Configuration Management', 'Software Engineering Management',
      'Software Engineering Process', 'Software Engineering Models and Methods', 'Software Quality',
      'Software Security', 'Software Engineering Professional Practice', 'Software Engineering Economics',
      'Computing Foundations', 'Mathematical Foundations', 'Engineering Foundations',
      'Behavioural Psychology', 'Building in Nigeria'
    ));