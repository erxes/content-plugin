CREATE TABLE "content_former_slugs" (
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"object_type" text NOT NULL,
	"slug" text NOT NULL,
	"object_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "content_former_slugs_pkey" PRIMARY KEY("org_id","website_id","object_type","slug")
);
--> statement-breakpoint
CREATE TABLE "content_redirects" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"from_path" text NOT NULL,
	"to_url" text NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content_autosaves" (
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"user_id" text NOT NULL,
	"object_type" text NOT NULL,
	"key" text NOT NULL,
	"language" text NOT NULL,
	"object_id" text,
	"data" jsonb NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "content_autosaves_pkey" PRIMARY KEY("org_id","user_id","object_type","key","language")
);
--> statement-breakpoint
CREATE TABLE "content_comments" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"post_id" text NOT NULL,
	"parent_id" text,
	"author_kind" text NOT NULL,
	"author_id" text,
	"author_name" text NOT NULL,
	"author_email" text DEFAULT '' NOT NULL,
	"content" text NOT NULL,
	"status" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "content_post_revisions" ALTER COLUMN "post_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "content_pages" ADD COLUMN "seo_title" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "content_pages" ADD COLUMN "seo_description" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "content_pages" ADD COLUMN "seo_keywords" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "content_pages" ADD COLUMN "seo_image" jsonb;--> statement-breakpoint
ALTER TABLE "content_post_revisions" ADD COLUMN "page_id" text;--> statement-breakpoint
ALTER TABLE "content_post_revisions" ADD COLUMN "page_items" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "content_categories" ADD COLUMN "seo_title" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "content_categories" ADD COLUMN "seo_description" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "content_categories" ADD COLUMN "seo_keywords" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "content_categories" ADD COLUMN "seo_image" jsonb;--> statement-breakpoint
ALTER TABLE "content_posts" ADD COLUMN "comments_open" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "content_translations" ADD COLUMN "slug" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "content_translations" ADD COLUMN "seo_title" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "content_translations" ADD COLUMN "seo_description" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "content_websites" ADD COLUMN "comment_approval" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "content_websites" ADD COLUMN "guest_comments" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "content_former_slugs" ADD CONSTRAINT "content_former_slugs_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_redirects" ADD CONSTRAINT "content_redirects_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_autosaves" ADD CONSTRAINT "content_autosaves_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_comments" ADD CONSTRAINT "content_comments_post_fkey" FOREIGN KEY ("org_id","post_id") REFERENCES "public"."content_posts"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_comments" ADD CONSTRAINT "content_comments_parent_fkey" FOREIGN KEY ("parent_id") REFERENCES "public"."content_comments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "content_former_slugs_object_idx" ON "content_former_slugs" USING btree ("org_id","object_type","object_id");--> statement-breakpoint
CREATE UNIQUE INDEX "content_redirects_website_path_key" ON "content_redirects" USING btree ("org_id","website_id","from_path");--> statement-breakpoint
CREATE INDEX "content_autosaves_updated_idx" ON "content_autosaves" USING btree ("org_id","updated_at");--> statement-breakpoint
CREATE INDEX "content_comments_post_idx" ON "content_comments" USING btree ("org_id","post_id","status","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "content_comments_parent_idx" ON "content_comments" USING btree ("org_id","parent_id") WHERE "content_comments"."parent_id" is not null;--> statement-breakpoint
CREATE INDEX "content_comments_website_idx" ON "content_comments" USING btree ("org_id","website_id","status","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "content_comments_author_idx" ON "content_comments" USING btree ("org_id","author_id");--> statement-breakpoint
CREATE UNIQUE INDEX "content_pages_org_id_key" ON "content_pages" USING btree ("org_id","id");--> statement-breakpoint
ALTER TABLE "content_post_revisions" ADD CONSTRAINT "content_post_revisions_page_fkey" FOREIGN KEY ("org_id","page_id") REFERENCES "public"."content_pages"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "content_post_revisions_page_idx" ON "content_post_revisions" USING btree ("org_id","page_id","language","created_at" DESC NULLS LAST,"id" DESC NULLS LAST) WHERE "content_post_revisions"."page_id" is not null;--> statement-breakpoint
CREATE INDEX "content_translations_slug_idx" ON "content_translations" USING btree ("org_id","website_id","object_type","slug") WHERE "content_translations"."slug" <> '';--> statement-breakpoint
ALTER TABLE "content_post_revisions" ADD CONSTRAINT "content_post_revisions_owner_check" CHECK (num_nonnulls("content_post_revisions"."post_id", "content_post_revisions"."page_id") = 1);--> statement-breakpoint
SELECT core_enable_tenant_rls('content_former_slugs');--> statement-breakpoint
SELECT core_enable_tenant_rls('content_redirects');--> statement-breakpoint
SELECT core_enable_tenant_rls('content_autosaves');--> statement-breakpoint
SELECT core_enable_tenant_rls('content_comments');--> statement-breakpoint
-- Moderating comments is a right of its own. Every role that approves posts gets it; the table owner
-- grants it across organisations.
ALTER TABLE "content_roles" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
UPDATE "content_roles" SET "permissions" = array_append("permissions", 'content.comment.moderate'), "updated_at" = now() WHERE 'content.post.approve' = ANY("permissions") AND NOT 'content.comment.moderate' = ANY("permissions");--> statement-breakpoint
ALTER TABLE "content_roles" FORCE ROW LEVEL SECURITY;
