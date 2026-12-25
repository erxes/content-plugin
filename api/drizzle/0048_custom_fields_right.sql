-- Custom fields get their own right. Every role that saw websites and posts saw their custom
-- fields, so it keeps them; the table owner grants it across organisations.
ALTER TABLE "content_roles" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
UPDATE "content_roles" SET "permissions" = array_append("permissions", 'content.post.custom_fields'), "updated_at" = now() WHERE 'content.post.view' = ANY("permissions") AND NOT 'content.post.custom_fields' = ANY("permissions");--> statement-breakpoint
ALTER TABLE "content_roles" FORCE ROW LEVEL SECURITY;
