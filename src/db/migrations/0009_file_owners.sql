SET lock_timeout = '5s';--> statement-breakpoint
ALTER TABLE "files" ALTER COLUMN "course_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "owner_kind" text DEFAULT 'course' NOT NULL;--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "person_id" text;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_person_id_users_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_owner_check" CHECK ("files"."owner_kind" in ('course', 'person', 'institution')
        and ("files"."owner_kind" = 'course') = ("files"."course_id" is not null)
        and ("files"."owner_kind" = 'person') = ("files"."person_id" is not null)) NOT VALID;
