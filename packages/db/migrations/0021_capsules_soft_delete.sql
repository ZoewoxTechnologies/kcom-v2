ALTER TABLE "activity_log" DROP CONSTRAINT "activity_log_action_valid";--> statement-breakpoint
DROP INDEX "capsules_one_per_lagos_day_idx";--> statement-breakpoint
ALTER TABLE "capsules" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "capsules_one_per_lagos_day_idx" ON "capsules" USING btree ((("publish_at" AT TIME ZONE 'Africa/Lagos')::date)) WHERE "capsules"."status" <> 'draft' AND "capsules"."deleted_at" IS NULL;--> statement-breakpoint
ALTER TABLE "activity_log" ADD CONSTRAINT "activity_log_action_valid" CHECK ("activity_log"."action" IN ('create', 'update', 'publish', 'unpublish', 'delete', 'restore'));