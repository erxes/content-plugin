CREATE TABLE "content_post_type_access" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"user_id" text NOT NULL,
	"type_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "content_post_type_access_key" UNIQUE("org_id","website_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "content_post_type_access" ADD CONSTRAINT "content_post_type_access_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
SELECT core_enable_tenant_rls('content_post_type_access');
