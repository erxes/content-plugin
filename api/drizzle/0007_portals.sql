ALTER TABLE "content_websites" RENAME COLUMN "core_website_id" TO "portal_id";--> statement-breakpoint
ALTER INDEX "content_websites_core_website_id_key" RENAME TO "content_websites_portal_id_key";--> statement-breakpoint
ALTER TABLE "content_websites" ADD COLUMN "portal_access" text DEFAULT 'read' NOT NULL;--> statement-breakpoint
-- A website's key rule moves onto the website; the table owner copies it across organisations.
ALTER TABLE "content_websites" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "content_website_keys" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
UPDATE "content_websites" w SET "portal_access" = k."access" FROM "content_website_keys" k WHERE k."org_id" = w."org_id" AND k."website_id" = w."id";--> statement-breakpoint
ALTER TABLE "content_websites" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "content_website_keys";
