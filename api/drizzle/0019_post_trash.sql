CREATE TABLE "content_post_events" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"post_id" text NOT NULL,
	"post_title" text NOT NULL,
	"kind" text NOT NULL,
	"user_id" text,
	"at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "content_posts" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "content_posts" ADD COLUMN "deleted_by" text;--> statement-breakpoint
ALTER TABLE "content_post_events" ADD CONSTRAINT "content_post_events_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "content_post_events_website_at_idx" ON "content_post_events" USING btree ("org_id","website_id","at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "content_post_events_post_at_idx" ON "content_post_events" USING btree ("org_id","post_id","at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "content_posts_trash_idx" ON "content_posts" USING btree ("org_id","website_id","deleted_at" DESC NULLS LAST) WHERE "content_posts"."deleted_at" is not null;--> statement-breakpoint
SELECT core_enable_tenant_rls('content_post_events');
