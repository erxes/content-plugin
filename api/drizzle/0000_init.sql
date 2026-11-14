CREATE TABLE "content_field_groups" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"parent_id" text,
	"label" text NOT NULL,
	"code" text NOT NULL,
	"order" integer NOT NULL,
	"post_type_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"page_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"category_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"post_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"fields" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content_menu_items" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"parent_id" text,
	"kind" text NOT NULL,
	"label" text NOT NULL,
	"link_type" text DEFAULT 'url' NOT NULL,
	"target_id" text,
	"url" text DEFAULT '' NOT NULL,
	"icon" text DEFAULT '' NOT NULL,
	"order" integer NOT NULL,
	"open_in_new_tab" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content_pages" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"parent_id" text,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"content" text DEFAULT '' NOT NULL,
	"layout" text DEFAULT '' NOT NULL,
	"status" text DEFAULT '' NOT NULL,
	"cover_image" text DEFAULT '' NOT NULL,
	"page_items" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"thumbnail" jsonb,
	"images" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"video" jsonb,
	"audio" jsonb,
	"documents" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"attachments" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"pdf_attachment" jsonb,
	"video_url" text DEFAULT '' NOT NULL,
	"custom_fields_data" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content_categories" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"parent_id" text,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"custom_fields_data" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content_post_types" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"code" text NOT NULL,
	"label" text NOT NULL,
	"plural_label" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "content_post_types_code_check" CHECK ("content_post_types"."code" ~ '^[a-zA-Z0-9_]+$')
);
--> statement-breakpoint
CREATE TABLE "content_post_views" (
	"org_id" text NOT NULL,
	"post_id" text NOT NULL,
	"day" date NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "content_post_views_pkey" PRIMARY KEY("org_id","post_id","day")
);
--> statement-breakpoint
CREATE TABLE "content_posts" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"number" integer NOT NULL,
	"type" text DEFAULT 'post' NOT NULL,
	"title" text NOT NULL,
	"slug" text NOT NULL,
	"content" text DEFAULT '' NOT NULL,
	"excerpt" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"category_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"tag_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"author_kind" text DEFAULT 'member' NOT NULL,
	"author_id" text,
	"featured" boolean DEFAULT false NOT NULL,
	"featured_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	"scheduled_at" timestamp with time zone,
	"archive_at" timestamp with time zone,
	"seo_title" text DEFAULT '' NOT NULL,
	"seo_description" text DEFAULT '' NOT NULL,
	"view_count" integer DEFAULT 0 NOT NULL,
	"reactions" text[] DEFAULT '{}'::text[] NOT NULL,
	"reaction_counts" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"thumbnail" jsonb,
	"images" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"video" jsonb,
	"audio" jsonb,
	"documents" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"attachments" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"pdf_attachment" jsonb,
	"video_url" text DEFAULT '' NOT NULL,
	"custom_fields_data" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "content_posts_number_check" CHECK ("content_posts"."number" > 0)
);
--> statement-breakpoint
CREATE TABLE "content_tags" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"color_code" text DEFAULT '' NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content_translations" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"object_type" text NOT NULL,
	"object_id" text NOT NULL,
	"language" text NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"content" text DEFAULT '' NOT NULL,
	"excerpt" text DEFAULT '' NOT NULL,
	"custom_fields_data" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content_website_keys" (
	"key_hash" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"access" text DEFAULT 'read' NOT NULL,
	"preview" text NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content_websites" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"domain" text DEFAULT '' NOT NULL,
	"public_url" text DEFAULT '' NOT NULL,
	"meta_title" text DEFAULT '' NOT NULL,
	"meta_description" text DEFAULT '' NOT NULL,
	"meta_keywords" text[] DEFAULT '{}'::text[] NOT NULL,
	"meta_image" jsonb,
	"site_logo" jsonb,
	"favicon" jsonb,
	"google_tracking_id" text DEFAULT '' NOT NULL,
	"google_tag_manager_id" text DEFAULT '' NOT NULL,
	"custom_scripts" text[] DEFAULT '{}'::text[] NOT NULL,
	"default_post_status" text DEFAULT 'draft' NOT NULL,
	"allow_comments" boolean DEFAULT false NOT NULL,
	"language" text DEFAULT 'en' NOT NULL,
	"languages" text[] DEFAULT '{en}'::text[] NOT NULL,
	"post_url_field" text DEFAULT 'id' NOT NULL,
	"post_url_prefix" text DEFAULT '/posts' NOT NULL,
	"access_policy" text DEFAULT 'open' NOT NULL,
	"member_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "content_websites_language_check" CHECK ("content_websites"."language" = any("content_websites"."languages"))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "content_field_groups_website_code_key" ON "content_field_groups" USING btree ("org_id","website_id","code");
--> statement-breakpoint
CREATE INDEX "content_menu_items_website_kind_idx" ON "content_menu_items" USING btree ("org_id","website_id","kind","order");
--> statement-breakpoint
CREATE UNIQUE INDEX "content_pages_website_slug_key" ON "content_pages" USING btree ("org_id","website_id","slug");
--> statement-breakpoint
CREATE UNIQUE INDEX "content_categories_website_slug_key" ON "content_categories" USING btree ("org_id","website_id","slug");
--> statement-breakpoint
CREATE UNIQUE INDEX "content_post_types_website_code_key" ON "content_post_types" USING btree ("org_id","website_id","code");
--> statement-breakpoint
CREATE INDEX "content_post_views_day_idx" ON "content_post_views" USING btree ("org_id","day");
--> statement-breakpoint
CREATE UNIQUE INDEX "content_posts_org_id_key" ON "content_posts" USING btree ("org_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "content_posts_website_slug_key" ON "content_posts" USING btree ("org_id","website_id","slug");
--> statement-breakpoint
CREATE UNIQUE INDEX "content_posts_website_number_key" ON "content_posts" USING btree ("org_id","website_id","number");
--> statement-breakpoint
CREATE INDEX "content_posts_website_created_idx" ON "content_posts" USING btree ("org_id","website_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);
--> statement-breakpoint
CREATE INDEX "content_posts_categories_idx" ON "content_posts" USING gin ("category_ids");
--> statement-breakpoint
CREATE INDEX "content_posts_tags_idx" ON "content_posts" USING gin ("tag_ids");
--> statement-breakpoint
CREATE INDEX "content_posts_due_idx" ON "content_posts" USING btree ("org_id","website_id") WHERE "content_posts"."status" = 'scheduled' or "content_posts"."archive_at" is not null;
--> statement-breakpoint
CREATE UNIQUE INDEX "content_tags_website_slug_key" ON "content_tags" USING btree ("org_id","website_id","slug");
--> statement-breakpoint
CREATE UNIQUE INDEX "content_translations_object_language_key" ON "content_translations" USING btree ("org_id","object_type","object_id","language");
--> statement-breakpoint
CREATE UNIQUE INDEX "content_website_keys_website_id_key" ON "content_website_keys" USING btree ("website_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "content_websites_org_id_key" ON "content_websites" USING btree ("org_id","id");
--> statement-breakpoint
ALTER TABLE "content_field_groups" ADD CONSTRAINT "content_field_groups_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "content_menu_items" ADD CONSTRAINT "content_menu_items_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "content_menu_items" ADD CONSTRAINT "content_menu_items_parent_fkey" FOREIGN KEY ("parent_id") REFERENCES "public"."content_menu_items"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "content_pages" ADD CONSTRAINT "content_pages_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "content_pages" ADD CONSTRAINT "content_pages_parent_fkey" FOREIGN KEY ("parent_id") REFERENCES "public"."content_pages"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "content_categories" ADD CONSTRAINT "content_categories_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "content_categories" ADD CONSTRAINT "content_categories_parent_fkey" FOREIGN KEY ("parent_id") REFERENCES "public"."content_categories"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "content_post_types" ADD CONSTRAINT "content_post_types_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "content_post_views" ADD CONSTRAINT "content_post_views_post_fkey" FOREIGN KEY ("org_id","post_id") REFERENCES "public"."content_posts"("org_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "content_posts" ADD CONSTRAINT "content_posts_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "content_tags" ADD CONSTRAINT "content_tags_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "content_translations" ADD CONSTRAINT "content_translations_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "content_website_keys" ADD CONSTRAINT "content_website_keys_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
SELECT core_enable_tenant_rls('content_categories');
--> statement-breakpoint
SELECT core_enable_tenant_rls('content_field_groups');
--> statement-breakpoint
SELECT core_enable_tenant_rls('content_menu_items');
--> statement-breakpoint
SELECT core_enable_tenant_rls('content_pages');
--> statement-breakpoint
SELECT core_enable_tenant_rls('content_post_types');
--> statement-breakpoint
SELECT core_enable_tenant_rls('content_post_views');
--> statement-breakpoint
SELECT core_enable_tenant_rls('content_posts');
--> statement-breakpoint
SELECT core_enable_tenant_rls('content_tags');
--> statement-breakpoint
SELECT core_enable_tenant_rls('content_translations');
--> statement-breakpoint
SELECT core_enable_tenant_rls('content_website_keys');
--> statement-breakpoint
SELECT core_enable_tenant_rls('content_websites');
