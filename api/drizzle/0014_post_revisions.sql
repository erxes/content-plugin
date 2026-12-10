CREATE TABLE "content_post_revisions" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"post_id" text NOT NULL,
	"language" text NOT NULL,
	"title" text NOT NULL,
	"content" text NOT NULL,
	"excerpt" text NOT NULL,
	"seo_title" text NOT NULL,
	"seo_description" text NOT NULL,
	"user_id" text,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "content_post_revisions" ADD CONSTRAINT "content_post_revisions_post_fkey" FOREIGN KEY ("org_id","post_id") REFERENCES "public"."content_posts"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "content_post_revisions_post_idx" ON "content_post_revisions" USING btree ("org_id","post_id","language","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
SELECT core_enable_tenant_rls('content_post_revisions');
