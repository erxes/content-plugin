CREATE TABLE "content_spelling_words" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"word" text NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "content_spelling_words_key" UNIQUE("org_id","website_id","word")
);
--> statement-breakpoint
ALTER TABLE "content_spelling_words" ADD CONSTRAINT "content_spelling_words_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
SELECT core_enable_tenant_rls('content_spelling_words');
