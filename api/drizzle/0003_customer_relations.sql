-- Customers' follows, as core's customer filter reads them (the manifest's
-- `relations`, src/relations.ts): "follows ≥ 1 where website is Blog",
-- "followed a category in the last 30 days". One row per subscription;
-- `record_id` is the core customer. It reads as its owner, this plugin's role,
-- so the tables' row level security keeps it to the organisation core is
-- filtering. A follow of the whole website has no category.

CREATE VIEW "content_customer_follows" AS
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
LEFT JOIN "content_categories" c ON c."org_id" = s."org_id" AND c."id" = s."category_id";
--> statement-breakpoint
-- Core reads it as erxes_core_reader, its role for plugins' views.
GRANT SELECT ON "content_customer_follows" TO erxes_core_reader;
