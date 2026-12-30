-- The activity log gets its own right. Every role that read the reports read the audit log it
-- replaces, so it keeps it; the table owner grants it across organisations.
ALTER TABLE "content_roles" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
UPDATE "content_roles" SET "permissions" = array_append("permissions", 'content.activity.view'), "updated_at" = now() WHERE 'content.reports.view' = ANY("permissions") AND NOT 'content.activity.view' = ANY("permissions");--> statement-breakpoint
ALTER TABLE "content_roles" FORCE ROW LEVEL SECURITY;
