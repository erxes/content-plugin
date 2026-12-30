CREATE TABLE "content_activity" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"website_id" text,
	"object_type" text NOT NULL,
	"object_id" text NOT NULL,
	"object_name" text NOT NULL,
	"action" text NOT NULL,
	"field" text,
	"before" jsonb,
	"after" jsonb,
	"user_id" text,
	"at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
-- Before the copy: on a filled table Postgres checks the key under row level security, which hides
-- every website here, and refuses it.
ALTER TABLE "content_activity" ADD CONSTRAINT "content_activity_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- The posts' history moves into the log; the table owner copies it across organisations.
ALTER TABLE "content_post_events" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
INSERT INTO "content_activity" ("id", "org_id", "website_id", "object_type", "object_id", "object_name", "action", "user_id", "at", "details")
SELECT "id", "org_id", "website_id", 'post', "post_id", "post_title", "kind", "user_id", "at", "details" FROM "content_post_events";--> statement-breakpoint
DROP TABLE "content_post_events";--> statement-breakpoint
CREATE INDEX "content_activity_website_at_idx" ON "content_activity" USING btree ("org_id","website_id","at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "content_activity_object_at_idx" ON "content_activity" USING btree ("org_id","object_id","at" DESC NULLS LAST);--> statement-breakpoint
SELECT core_enable_tenant_rls('content_activity');