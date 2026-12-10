CREATE TABLE "content_edit_locks" (
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"object_type" text NOT NULL,
	"object_id" text NOT NULL,
	"user_id" text NOT NULL,
	"heartbeat_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "content_edit_locks_pkey" PRIMARY KEY("org_id","object_type","object_id")
);
--> statement-breakpoint
ALTER TABLE "content_edit_locks" ADD CONSTRAINT "content_edit_locks_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
SELECT core_enable_tenant_rls('content_edit_locks');
