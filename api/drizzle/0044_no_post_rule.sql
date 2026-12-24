-- No rule names one post any more. A rule group with `post is` showed only on that post, so it
-- goes whole: without that rule it would show on every post its other rules allow. A `post isNot`
-- rule comes out of its group, and a group left with no rule goes. A field group left with no
-- group shows nowhere until a member points it somewhere else. Forced row level security shows a
-- migration no organisation's rows, so the owner lifts it for the update, as 0043 does.
ALTER TABLE "content_field_groups" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
UPDATE "content_field_groups" g SET "rules" = coalesce((
  SELECT jsonb_agg(s.kept ORDER BY s.at)
  FROM (
    SELECT o.at, (
      SELECT jsonb_agg(r.rule ORDER BY r.at)
      FROM jsonb_array_elements(o.grp) WITH ORDINALITY r(rule, at)
      WHERE r.rule ->> 'param' <> 'post'
    ) AS kept
    FROM jsonb_array_elements(g."rules") WITH ORDINALITY o(grp, at)
    WHERE NOT o.grp @> '[{"param": "post", "operator": "is"}]'
  ) s
  WHERE s.kept IS NOT NULL
), '[]'::jsonb)
WHERE jsonb_path_exists(g."rules", '$[*][*] ? (@.param == "post")');--> statement-breakpoint
ALTER TABLE "content_field_groups" FORCE ROW LEVEL SECURITY;
