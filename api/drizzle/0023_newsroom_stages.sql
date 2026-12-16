ALTER TABLE "content_posts" ADD COLUMN "reviewer_id" text;--> statement-breakpoint
ALTER TABLE "content_posts" ADD COLUMN "review_accepted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "content_posts" ADD COLUMN "first_sent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "content_posts" ADD COLUMN "stage" text GENERATED ALWAYS AS (case
        when deleted_at is not null then 'deleted'
        when status <> 'draft' then status
        when review_accepted_at is not null then 'accepted'
        when review_requested_at is not null then 'sent'
        when published_at is null and first_sent_at is null then 'new'
        else 'unpublished'
      end) STORED;--> statement-breakpoint
UPDATE "content_posts" p SET "first_sent_at" = coalesce(
  (SELECT min(e."at") FROM "content_post_events" e WHERE e."org_id" = p."org_id" AND e."post_id" = p."id" AND e."kind" = 'review_requested'),
  p."review_requested_at",
  p."updated_at"
) WHERE p."review_requested_at" IS NOT NULL OR p."review_note" <> '' OR EXISTS (
  SELECT 1 FROM "content_post_events" e WHERE e."org_id" = p."org_id" AND e."post_id" = p."id" AND e."kind" = 'review_requested'
);
