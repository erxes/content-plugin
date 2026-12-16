ALTER TABLE "content_menu_items" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "content_menu_items" ADD COLUMN "deleted_by" text;--> statement-breakpoint
ALTER TABLE "content_pages" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "content_pages" ADD COLUMN "deleted_by" text;--> statement-breakpoint
ALTER TABLE "content_categories" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "content_categories" ADD COLUMN "deleted_by" text;--> statement-breakpoint
ALTER TABLE "content_tags" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "content_tags" ADD COLUMN "deleted_by" text;--> statement-breakpoint
CREATE INDEX "content_menu_items_trash_idx" ON "content_menu_items" USING btree ("org_id","website_id","deleted_at" DESC NULLS LAST) WHERE "content_menu_items"."deleted_at" is not null;--> statement-breakpoint
CREATE INDEX "content_pages_trash_idx" ON "content_pages" USING btree ("org_id","website_id","deleted_at" DESC NULLS LAST) WHERE "content_pages"."deleted_at" is not null;--> statement-breakpoint
CREATE INDEX "content_categories_trash_idx" ON "content_categories" USING btree ("org_id","website_id","deleted_at" DESC NULLS LAST) WHERE "content_categories"."deleted_at" is not null;--> statement-breakpoint
CREATE INDEX "content_tags_trash_idx" ON "content_tags" USING btree ("org_id","website_id","deleted_at" DESC NULLS LAST) WHERE "content_tags"."deleted_at" is not null;--> statement-breakpoint
-- A follow of a category in the Trash waits there with it.
CREATE OR REPLACE VIEW "content_customer_follows" AS
SELECT
  s."org_id",
  s."customer_id" AS "record_id",
  w."name" AS "website",
  c."name" AS "category",
  s."category_id" IS NULL AS "whole_website",
  s."email",
  s."created_at" AS "followed_at"
FROM "content_subscriptions" s
JOIN "content_websites" w ON w."org_id" = s."org_id" AND w."id" = s."website_id"
LEFT JOIN "content_categories" c ON c."org_id" = s."org_id" AND c."id" = s."category_id"
WHERE c."deleted_at" IS NULL;
