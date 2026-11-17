ALTER TABLE "content_pages" ALTER COLUMN "status" SET DEFAULT 'draft';--> statement-breakpoint
ALTER TABLE "content_pages" ADD CONSTRAINT "content_pages_status_check" CHECK ("content_pages"."status" in ('draft', 'published'));
