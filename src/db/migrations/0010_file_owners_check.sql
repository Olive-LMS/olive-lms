COMMIT;--> statement-breakpoint
SET lock_timeout = '5s';--> statement-breakpoint
DROP INDEX CONCURRENTLY IF EXISTS "files_person_id_idx";--> statement-breakpoint
CREATE INDEX CONCURRENTLY "files_person_id_idx" ON "files" USING btree ("person_id");--> statement-breakpoint
BEGIN;--> statement-breakpoint
ALTER TABLE "files" VALIDATE CONSTRAINT "files_person_id_users_id_fk";--> statement-breakpoint
ALTER TABLE "files" VALIDATE CONSTRAINT "files_owner_check";
