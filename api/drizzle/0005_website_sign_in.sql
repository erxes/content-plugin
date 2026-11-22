ALTER TABLE "content_websites" ADD COLUMN "origins" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "content_websites" ADD COLUMN "core_website_id" text;--> statement-breakpoint
CREATE UNIQUE INDEX "content_websites_core_website_id_key" ON "content_websites" USING btree ("org_id","core_website_id");