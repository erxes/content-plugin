-- Reports get their own right. Every role that saw everyone's posts read the reports, so it keeps
-- them; the table owner grants it across organisations.
ALTER TABLE "content_roles" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
UPDATE "content_roles" SET "permissions" = array_append("permissions", 'content.reports.view'), "updated_at" = now() WHERE 'content.post.all_authors' = ANY("permissions") AND NOT 'content.reports.view' = ANY("permissions");--> statement-breakpoint
ALTER TABLE "content_roles" FORCE ROW LEVEL SECURITY;
