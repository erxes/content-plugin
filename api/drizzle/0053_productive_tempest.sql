DROP INDEX "content_file_folders_website_name_key";--> statement-breakpoint
ALTER TABLE "content_file_folders" ADD COLUMN "parent_id" text;--> statement-breakpoint
ALTER TABLE "content_file_folders" ADD COLUMN "shared" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "content_file_folders" ADD CONSTRAINT "content_file_folders_parent_fkey" FOREIGN KEY ("parent_id") REFERENCES "public"."content_file_folders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "content_file_folders_website_name_key" ON "content_file_folders" USING btree ("org_id","website_id",coalesce("parent_id", ''),lower("name"));--> statement-breakpoint
-- Seeing every file of the media library is a right of its own. Every role that sees posts saw
-- them, so it keeps them; the table owner grants it across organisations.
ALTER TABLE "content_roles" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
UPDATE "content_roles" SET "permissions" = array_append("permissions", 'content.file.all_uploaders'), "updated_at" = now() WHERE 'content.post.view' = ANY("permissions") AND NOT 'content.file.all_uploaders' = ANY("permissions");--> statement-breakpoint
ALTER TABLE "content_roles" FORCE ROW LEVEL SECURITY;
