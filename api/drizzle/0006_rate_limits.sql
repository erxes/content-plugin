CREATE TABLE "content_rate_limits" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"key" text NOT NULL,
	"hits" integer NOT NULL,
	"reset_at" timestamp with time zone NOT NULL,
	CONSTRAINT "content_rate_limits_key" UNIQUE("org_id","key")
);
--> statement-breakpoint
CREATE INDEX "content_rate_limits_reset_idx" ON "content_rate_limits" USING btree ("org_id","reset_at");--> statement-breakpoint
ALTER TABLE "content_rate_limits" SET UNLOGGED;--> statement-breakpoint
SELECT core_enable_tenant_rls('content_rate_limits');
