CREATE TABLE "content_watermarked_files" (
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"file_id" text NOT NULL,
	"copy_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "content_watermarked_files_pkey" PRIMARY KEY("org_id","file_id")
);
--> statement-breakpoint
ALTER TABLE "content_websites" ADD COLUMN "watermark" jsonb;--> statement-breakpoint
ALTER TABLE "content_websites" ADD COLUMN "watermark_since" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "content_watermarked_files" ADD CONSTRAINT "content_watermarked_files_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
SELECT core_enable_tenant_rls('content_watermarked_files');
