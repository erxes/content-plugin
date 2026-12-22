ALTER TABLE "content_websites" ADD COLUMN "kind" text DEFAULT 'site' NOT NULL;--> statement-breakpoint
-- A website that already works as a newsroom stays one: it has a dateline, a watermark or banners
-- on, or a post of it was sent for review, so nothing it serves goes away. Every other website
-- becomes a company's. The table owner reads
-- across organisations.
ALTER TABLE "content_websites" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "content_posts" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
UPDATE "content_websites" w SET "kind" = 'news' WHERE w."post_dateline" <> '' OR w."watermark" IS NOT NULL OR w."banners_enabled" OR EXISTS (SELECT 1 FROM "content_posts" p WHERE p."org_id" = w."org_id" AND p."website_id" = w."id" AND (p."first_sent_at" IS NOT NULL OR p."review_requested_at" IS NOT NULL));--> statement-breakpoint
ALTER TABLE "content_posts" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "content_websites" FORCE ROW LEVEL SECURITY;
