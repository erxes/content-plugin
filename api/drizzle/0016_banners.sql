CREATE TABLE "content_banner_placements" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"width" integer,
	"height" integer,
	"rotation" text DEFAULT 'random' NOT NULL,
	"after_paragraph" integer,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "content_banner_placements_code_key" UNIQUE("org_id","website_id","code")
);
--> statement-breakpoint
CREATE TABLE "content_banner_stats" (
	"org_id" text NOT NULL,
	"banner_id" text NOT NULL,
	"day" date NOT NULL,
	"impressions" integer DEFAULT 0 NOT NULL,
	"clicks" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "content_banner_stats_pkey" PRIMARY KEY("org_id","banner_id","day")
);
--> statement-breakpoint
CREATE TABLE "content_banners" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"name" text NOT NULL,
	"advertiser_id" text,
	"placement_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"kind" text DEFAULT 'image' NOT NULL,
	"image" jsonb,
	"mobile_image" jsonb,
	"html" text DEFAULT '' NOT NULL,
	"link" text DEFAULT '' NOT NULL,
	"alt_text" text DEFAULT '' NOT NULL,
	"new_tab" boolean DEFAULT true NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"weight" integer DEFAULT 1 NOT NULL,
	"category_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"languages" text[] DEFAULT '{}'::text[] NOT NULL,
	"devices" text[] DEFAULT '{}'::text[] NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "content_banners_org_id_key" UNIQUE("org_id","id")
);
--> statement-breakpoint
ALTER TABLE "content_websites" ADD COLUMN "banners_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "content_banner_placements" ADD CONSTRAINT "content_banner_placements_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_banner_stats" ADD CONSTRAINT "content_banner_stats_banner_fkey" FOREIGN KEY ("org_id","banner_id") REFERENCES "public"."content_banners"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_banners" ADD CONSTRAINT "content_banners_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "content_banner_stats_day_idx" ON "content_banner_stats" USING btree ("org_id","day");--> statement-breakpoint
CREATE INDEX "content_banners_website_status_idx" ON "content_banners" USING btree ("org_id","website_id","status");--> statement-breakpoint
SELECT core_enable_tenant_rls('content_banner_placements');--> statement-breakpoint
SELECT core_enable_tenant_rls('content_banners');--> statement-breakpoint
SELECT core_enable_tenant_rls('content_banner_stats');
