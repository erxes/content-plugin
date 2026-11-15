CREATE TABLE "content_kb_articles" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"topic_id" text NOT NULL,
	"category_id" text NOT NULL,
	"title" text NOT NULL,
	"slug" text NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"content" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"is_private" boolean DEFAULT false NOT NULL,
	"scheduled_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	"published_by" text,
	"reactions" text[] DEFAULT '{}'::text[] NOT NULL,
	"reaction_counts" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"view_count" integer DEFAULT 0 NOT NULL,
	"thumbnail" jsonb,
	"attachments" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"pdf_attachment" jsonb,
	"created_by" text,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content_kb_categories" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"topic_id" text NOT NULL,
	"parent_id" text,
	"title" text NOT NULL,
	"slug" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"icon" text DEFAULT '' NOT NULL,
	"order" integer DEFAULT 0 NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content_kb_topics" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"title" text NOT NULL,
	"slug" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"color" text DEFAULT '' NOT NULL,
	"background_image" jsonb,
	"order" integer DEFAULT 0 NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "content_kb_articles_website_slug_key" ON "content_kb_articles" USING btree ("org_id","website_id","slug");
--> statement-breakpoint
CREATE INDEX "content_kb_articles_topic_updated_idx" ON "content_kb_articles" USING btree ("org_id","topic_id","updated_at" DESC NULLS LAST,"id" DESC NULLS LAST);
--> statement-breakpoint
CREATE INDEX "content_kb_articles_category_idx" ON "content_kb_articles" USING btree ("org_id","category_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "content_kb_categories_org_id_key" ON "content_kb_categories" USING btree ("org_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "content_kb_categories_website_slug_key" ON "content_kb_categories" USING btree ("org_id","website_id","slug");
--> statement-breakpoint
CREATE INDEX "content_kb_categories_topic_idx" ON "content_kb_categories" USING btree ("org_id","topic_id","order");
--> statement-breakpoint
CREATE UNIQUE INDEX "content_kb_topics_org_id_key" ON "content_kb_topics" USING btree ("org_id","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "content_kb_topics_website_slug_key" ON "content_kb_topics" USING btree ("org_id","website_id","slug");
--> statement-breakpoint
ALTER TABLE "content_kb_articles" ADD CONSTRAINT "content_kb_articles_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "content_kb_articles" ADD CONSTRAINT "content_kb_articles_topic_fkey" FOREIGN KEY ("org_id","topic_id") REFERENCES "public"."content_kb_topics"("org_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "content_kb_articles" ADD CONSTRAINT "content_kb_articles_category_fkey" FOREIGN KEY ("org_id","category_id") REFERENCES "public"."content_kb_categories"("org_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "content_kb_categories" ADD CONSTRAINT "content_kb_categories_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "content_kb_categories" ADD CONSTRAINT "content_kb_categories_topic_fkey" FOREIGN KEY ("org_id","topic_id") REFERENCES "public"."content_kb_topics"("org_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "content_kb_categories" ADD CONSTRAINT "content_kb_categories_parent_fkey" FOREIGN KEY ("org_id","parent_id") REFERENCES "public"."content_kb_categories"("org_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "content_kb_topics" ADD CONSTRAINT "content_kb_topics_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
SELECT core_enable_tenant_rls('content_kb_topics');
--> statement-breakpoint
SELECT core_enable_tenant_rls('content_kb_categories');
--> statement-breakpoint
SELECT core_enable_tenant_rls('content_kb_articles');
