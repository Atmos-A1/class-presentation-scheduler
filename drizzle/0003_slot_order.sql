ALTER TABLE "slots" ADD COLUMN "position" integer;--> statement-breakpoint
UPDATE "slots" s SET "position" = sub.rn
FROM (
  SELECT "id", row_number() OVER (
    PARTITION BY "sprint_id"
    ORDER BY "presentation_date" NULLS LAST, "created_at", "id"
  ) AS rn
  FROM "slots"
) sub
WHERE s."id" = sub."id" AND s."position" IS NULL;
