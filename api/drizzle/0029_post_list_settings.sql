ALTER TABLE "content_websites" ADD COLUMN "post_list_paging" text DEFAULT 'scroll' NOT NULL;--> statement-breakpoint
ALTER TABLE "content_websites" ADD COLUMN "post_dateline" text DEFAULT '' NOT NULL;