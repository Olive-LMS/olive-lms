CREATE TABLE "lesson_blocks" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"lesson_id" text NOT NULL,
	"ordinal" integer NOT NULL,
	"kind" text NOT NULL,
	"data" jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lesson_blocks_kind_check" CHECK ("lesson_blocks"."kind" in ('text', 'video', 'embed'))
);
--> statement-breakpoint
ALTER TABLE "notes" ALTER COLUMN "at_seconds" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "lesson_blocks" ADD CONSTRAINT "lesson_blocks_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_blocks" ADD CONSTRAINT "lesson_blocks_lesson_id_lessons_id_fk" FOREIGN KEY ("lesson_id") REFERENCES "public"."lessons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lesson_blocks_org_id_idx" ON "lesson_blocks" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "lesson_blocks_lesson_id_idx" ON "lesson_blocks" USING btree ("lesson_id");--> statement-breakpoint
CREATE UNIQUE INDEX "lesson_blocks_one_video_unique" ON "lesson_blocks" USING btree ("lesson_id") WHERE "lesson_blocks"."kind" = 'video';