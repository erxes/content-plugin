CREATE TABLE "content_file_downloads" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"name" text NOT NULL,
	"files" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "content_file_downloads" ADD CONSTRAINT "content_file_downloads_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "content_file_downloads_created_idx" ON "content_file_downloads" USING btree ("org_id","created_at");--> statement-breakpoint
SELECT core_enable_tenant_rls('content_file_downloads');--> statement-breakpoint
-- Downloading many files as a ZIP is a right of its own. Every role that manages the media library
-- gets it; the table owner grants it across organisations.
ALTER TABLE "content_roles" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
UPDATE "content_roles" SET "permissions" = array_append("permissions", 'content.file.download'), "updated_at" = now() WHERE 'content.file.manage' = ANY("permissions") AND NOT 'content.file.download' = ANY("permissions");--> statement-breakpoint
ALTER TABLE "content_roles" FORCE ROW LEVEL SECURITY;
