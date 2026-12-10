ALTER TABLE "content_posts" ADD COLUMN "review_requested_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "content_posts" ADD COLUMN "review_requested_by" text;--> statement-breakpoint
ALTER TABLE "content_posts" ADD COLUMN "review_note" text DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE INDEX "content_posts_review_idx" ON "content_posts" USING btree ("org_id","website_id","review_requested_at") WHERE "content_posts"."review_requested_at" is not null;