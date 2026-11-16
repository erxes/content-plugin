CREATE TABLE "content_subscriptions" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"customer_id" text NOT NULL,
	"category_id" text,
	"email" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "content_subscriptions_key" UNIQUE NULLS NOT DISTINCT("org_id","website_id","customer_id","category_id")
);
--> statement-breakpoint
ALTER TABLE "content_posts" ADD COLUMN "notify_subscribers" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "content_posts" ADD COLUMN "notified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "content_subscriptions" ADD CONSTRAINT "content_subscriptions_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_subscriptions" ADD CONSTRAINT "content_subscriptions_category_fkey" FOREIGN KEY ("category_id") REFERENCES "public"."content_categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "content_subscriptions_customer_idx" ON "content_subscriptions" USING btree ("org_id","customer_id");
--> statement-breakpoint
SELECT core_enable_tenant_rls('content_subscriptions');