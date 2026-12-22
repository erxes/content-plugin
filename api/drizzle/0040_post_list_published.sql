-- Large installations can prebuild this index concurrently before upgrading.
CREATE INDEX IF NOT EXISTS "content_posts_website_published_idx" ON "content_posts" USING btree ("org_id","website_id","published_at" DESC NULLS LAST,"created_at" DESC NULLS FIRST,"id" DESC NULLS FIRST) WHERE "content_posts"."deleted_at" is null;
