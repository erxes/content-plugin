CREATE INDEX "content_posts_title_trgm_idx" ON "content_posts" USING gin ("title" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "content_posts_slug_trgm_idx" ON "content_posts" USING gin ("slug" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "content_posts_excerpt_trgm_idx" ON "content_posts" USING gin ("excerpt" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "content_posts_content_trgm_idx" ON "content_posts" USING gin ("content" gin_trgm_ops);