ALTER TABLE "content_posts" ADD COLUMN "seo_keywords" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "content_posts" ADD COLUMN "seo_image" jsonb;