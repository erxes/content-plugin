-- Large installations can prebuild this index concurrently before upgrading.
CREATE INDEX IF NOT EXISTS "content_posts_pub_idx" ON "content_posts" USING btree ("org_id","website_id","status","published_at" DESC NULLS LAST,"id" DESC) INCLUDE ("category_ids") WHERE "content_posts"."deleted_at" is null;
