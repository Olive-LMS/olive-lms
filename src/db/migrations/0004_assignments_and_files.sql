CREATE TABLE "files" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"course_id" text NOT NULL,
	"uploaded_by" text NOT NULL,
	"name" text NOT NULL,
	"content_type" text NOT NULL,
	"size" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "files_size_check" CHECK ("files"."size" > 0)
);
--> statement-breakpoint
CREATE TABLE "assignments" (
	"grade_item_id" text PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"instructions" jsonb,
	"accepts_text" boolean NOT NULL,
	"accepts_link" boolean NOT NULL,
	"accepts_files" boolean NOT NULL,
	"late_policy" text NOT NULL,
	"late_until" timestamp with time zone,
	"max_attempts" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assignments_accepts_check" CHECK ("assignments"."accepts_text" or "assignments"."accepts_link" or "assignments"."accepts_files"),
	CONSTRAINT "assignments_late_check" CHECK ("assignments"."late_policy" in ('refuse', 'until', 'accept')
        and ("assignments"."late_policy" = 'until') = ("assignments"."late_until" is not null)),
	CONSTRAINT "assignments_attempts_check" CHECK ("assignments"."max_attempts" > 0)
);
--> statement-breakpoint
CREATE TABLE "submission_files" (
	"file_id" text PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"submission_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "submissions" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"grade_item_id" text NOT NULL,
	"user_id" text NOT NULL,
	"attempt" integer NOT NULL,
	"body" jsonb,
	"link" text,
	"submitted_at" timestamp with time zone NOT NULL,
	CONSTRAINT "submissions_attempt_check" CHECK ("submissions"."attempt" > 0)
);
--> statement-breakpoint
ALTER TABLE "lesson_blocks" DROP CONSTRAINT "lesson_blocks_kind_check";--> statement-breakpoint
ALTER TABLE "lesson_blocks" ADD COLUMN "file_id" text;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_grade_item_id_grade_items_id_fk" FOREIGN KEY ("grade_item_id") REFERENCES "public"."grade_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submission_files" ADD CONSTRAINT "submission_files_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."files"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submission_files" ADD CONSTRAINT "submission_files_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submission_files" ADD CONSTRAINT "submission_files_submission_id_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_grade_item_id_assignments_grade_item_id_fk" FOREIGN KEY ("grade_item_id") REFERENCES "public"."assignments"("grade_item_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "files_org_id_idx" ON "files" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "files_course_id_idx" ON "files" USING btree ("course_id");--> statement-breakpoint
CREATE INDEX "files_uploaded_by_idx" ON "files" USING btree ("uploaded_by");--> statement-breakpoint
CREATE INDEX "assignments_org_id_idx" ON "assignments" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "submission_files_org_id_idx" ON "submission_files" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "submission_files_submission_id_idx" ON "submission_files" USING btree ("submission_id");--> statement-breakpoint
CREATE INDEX "submissions_org_id_idx" ON "submissions" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "submissions_user_id_idx" ON "submissions" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "submissions_item_user_attempt_unique" ON "submissions" USING btree ("grade_item_id","user_id","attempt");--> statement-breakpoint
ALTER TABLE "lesson_blocks" ADD CONSTRAINT "lesson_blocks_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."files"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_blocks" ADD CONSTRAINT "lesson_blocks_file_id_unique" UNIQUE("file_id");--> statement-breakpoint
ALTER TABLE "lesson_blocks" ADD CONSTRAINT "lesson_blocks_file_check" CHECK (("lesson_blocks"."kind" in ('image', 'file')) = ("lesson_blocks"."file_id" is not null));--> statement-breakpoint
ALTER TABLE "lesson_blocks" ADD CONSTRAINT "lesson_blocks_kind_check" CHECK ("lesson_blocks"."kind" in ('text', 'video', 'embed', 'image', 'file'));