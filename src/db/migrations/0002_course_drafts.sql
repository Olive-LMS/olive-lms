ALTER TABLE "courses" ADD COLUMN "published_at" timestamp with time zone;--> statement-breakpoint
-- Every course was visible to its students before there were drafts.
UPDATE "courses" SET "published_at" = "created_at";
