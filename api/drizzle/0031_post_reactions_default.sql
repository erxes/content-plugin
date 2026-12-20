ALTER TABLE "content_posts" ADD COLUMN "own_reactions" text[];--> statement-breakpoint
ALTER TABLE "content_websites" ADD COLUMN "post_reactions" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
-- Posts that picked their reactions keep them; the rest (an empty list, the old default) take the
-- website's. Forced row-level security would hide every row from this update, so it is off for it.
ALTER TABLE "content_posts" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
UPDATE "content_posts" SET "own_reactions" = "reactions" WHERE "reactions" <> '{}'::text[];--> statement-breakpoint
ALTER TABLE "content_posts" FORCE ROW LEVEL SECURITY;
