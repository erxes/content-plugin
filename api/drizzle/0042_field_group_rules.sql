ALTER TABLE "content_field_groups" ADD COLUMN "rules" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
-- Each place a group showed becomes a group of one rule. A category showed the group on itself
-- and on the posts filed under it, so it becomes two. Forced row level security shows a migration
-- no organisation's rows, so the owner lifts it for the update; the lock ALTER TABLE takes keeps
-- every other session out until the migration commits, with it forced again.
ALTER TABLE "content_field_groups" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
UPDATE "content_field_groups" g SET "rules" = coalesce((
  SELECT jsonb_agg(jsonb_build_array(jsonb_build_object('param', r.param, 'operator', 'is', 'value', r.value)) ORDER BY r.at)
  FROM (
    SELECT 'postType' AS param, v AS value, 1 AS at FROM unnest(g."post_type_ids") v
    UNION ALL SELECT 'page', v, 2 FROM unnest(g."page_ids") v
    UNION ALL SELECT 'postCategory', v, 3 FROM unnest(g."category_ids") v
    UNION ALL SELECT 'category', v, 4 FROM unnest(g."category_ids") v
    UNION ALL SELECT 'post', v, 5 FROM unnest(g."post_ids") v
  ) r
), '[]'::jsonb);--> statement-breakpoint
ALTER TABLE "content_field_groups" FORCE ROW LEVEL SECURITY;
