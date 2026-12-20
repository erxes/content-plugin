CREATE TABLE "content_menus" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"name" text NOT NULL,
	"code" text NOT NULL,
	"order" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "content_menu_items" ADD COLUMN "target_ids" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "content_websites" ADD COLUMN "category_url" text DEFAULT '/category/{slug}' NOT NULL;--> statement-breakpoint
ALTER TABLE "content_menus" ADD CONSTRAINT "content_menus_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "content_menus_website_code_key" ON "content_menus" USING btree ("org_id","website_id","code");--> statement-breakpoint
-- The table owner moves every organisation's rows: the tables stop forcing row-level security
-- while it does, as in 0026.
ALTER TABLE "content_menu_items" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "content_websites" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "content_categories" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
-- Each menu in use becomes a menu, named after its code; main first, then by code.
INSERT INTO "content_menus" ("id", "org_id", "website_id", "name", "code", "order")
SELECT gen_random_uuid()::text, "org_id", "website_id", initcap("kind"), "kind",
  row_number() OVER (PARTITION BY "org_id", "website_id" ORDER BY "kind" <> 'main', "kind")
FROM (SELECT DISTINCT "org_id", "website_id", "kind" FROM "content_menu_items") AS "used";--> statement-breakpoint
UPDATE "content_menu_items" SET "target_ids" = ARRAY["target_id"] WHERE "target_id" IS NOT NULL;--> statement-breakpoint
-- Typed addresses that name only the website's own categories, as `/news?categoryId=a&categoryId=b`,
-- become links to those categories. The website's commonest such path becomes its category
-- address, so each entry's address comes out as it was typed.
CREATE TEMP TABLE "category_links" ON COMMIT DROP AS
SELECT i."id", i."org_id", i."website_id", split_part(i."url", '?', 1) AS "path",
  ARRAY(SELECT m[1] FROM regexp_matches(split_part(i."url", '?', 2), '(?:^|&)categoryId=([^&#]+)', 'g') AS m) AS "ids"
FROM "content_menu_items" i
WHERE i."link_type" = 'url'
  AND i."url" ~ '^/[^?#]*\?categoryId=[^&#]+(&categoryId=[^&#]+)*$';--> statement-breakpoint
DELETE FROM "category_links" l WHERE EXISTS (
  SELECT 1 FROM unnest(l."ids") AS "named"("id")
  WHERE NOT EXISTS (
    SELECT 1 FROM "content_categories" c
    WHERE c."org_id" = l."org_id" AND c."website_id" = l."website_id" AND c."id" = "named"."id"
      AND c."deleted_at" IS NULL
  )
);--> statement-breakpoint
CREATE TEMP TABLE "category_paths" ON COMMIT DROP AS
SELECT DISTINCT ON ("org_id", "website_id") "org_id", "website_id", "path"
FROM "category_links"
GROUP BY "org_id", "website_id", "path"
ORDER BY "org_id", "website_id", count(*) DESC, "path";--> statement-breakpoint
UPDATE "content_websites" w SET "category_url" = p."path" || '?categoryId={id}'
FROM "category_paths" p WHERE p."org_id" = w."org_id" AND p."website_id" = w."id";--> statement-breakpoint
UPDATE "content_menu_items" i SET "link_type" = 'category', "target_ids" = l."ids", "url" = ''
FROM "category_links" l
JOIN "category_paths" p ON p."org_id" = l."org_id" AND p."website_id" = l."website_id" AND p."path" = l."path"
WHERE i."id" = l."id";--> statement-breakpoint
ALTER TABLE "content_menu_items" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "content_websites" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "content_categories" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
SELECT core_enable_tenant_rls('content_menus');--> statement-breakpoint
ALTER TABLE "content_menu_items" ADD CONSTRAINT "content_menu_items_menu_fkey" FOREIGN KEY ("org_id","website_id","kind") REFERENCES "public"."content_menus"("org_id","website_id","code") ON DELETE cascade ON UPDATE cascade;