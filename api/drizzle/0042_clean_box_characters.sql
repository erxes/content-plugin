-- Removes the characters browsers draw as boxes (U+FFFC that Word and PDFs leave for an image,
-- U+FFFD and stray control characters) from stored bodies, and the paragraphs that held only
-- them, as `cleanBody` (api/src/modules/body.ts) does on save. The table owner reads across
-- organisations.
ALTER TABLE "content_posts" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "content_pages" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "content_translations" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "content_post_revisions" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
UPDATE "content_posts" SET "content" = regexp_replace(regexp_replace("content", '<(p|div)(?:\s[^>]*)?>(?:\s|&nbsp;|<br\s*/?>|</?span[^>]*>|[\uFFFC\uFFFD\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F])*[\uFFFC\uFFFD\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F](?:\s|&nbsp;|<br\s*/?>|</?span[^>]*>|[\uFFFC\uFFFD\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F])*</\1>', '', 'gi'), '[\uFFFC\uFFFD\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]', '', 'g') WHERE "content" ~ '[\uFFFC\uFFFD\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]';--> statement-breakpoint
UPDATE "content_pages" SET "content" = regexp_replace(regexp_replace("content", '<(p|div)(?:\s[^>]*)?>(?:\s|&nbsp;|<br\s*/?>|</?span[^>]*>|[\uFFFC\uFFFD\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F])*[\uFFFC\uFFFD\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F](?:\s|&nbsp;|<br\s*/?>|</?span[^>]*>|[\uFFFC\uFFFD\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F])*</\1>', '', 'gi'), '[\uFFFC\uFFFD\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]', '', 'g') WHERE "content" ~ '[\uFFFC\uFFFD\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]';--> statement-breakpoint
UPDATE "content_translations" SET "content" = regexp_replace(regexp_replace("content", '<(p|div)(?:\s[^>]*)?>(?:\s|&nbsp;|<br\s*/?>|</?span[^>]*>|[\uFFFC\uFFFD\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F])*[\uFFFC\uFFFD\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F](?:\s|&nbsp;|<br\s*/?>|</?span[^>]*>|[\uFFFC\uFFFD\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F])*</\1>', '', 'gi'), '[\uFFFC\uFFFD\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]', '', 'g') WHERE "content" ~ '[\uFFFC\uFFFD\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]';--> statement-breakpoint
UPDATE "content_post_revisions" SET "content" = regexp_replace(regexp_replace("content", '<(p|div)(?:\s[^>]*)?>(?:\s|&nbsp;|<br\s*/?>|</?span[^>]*>|[\uFFFC\uFFFD\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F])*[\uFFFC\uFFFD\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F](?:\s|&nbsp;|<br\s*/?>|</?span[^>]*>|[\uFFFC\uFFFD\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F])*</\1>', '', 'gi'), '[\uFFFC\uFFFD\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]', '', 'g') WHERE "content" ~ '[\uFFFC\uFFFD\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]';--> statement-breakpoint
ALTER TABLE "content_post_revisions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "content_translations" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "content_pages" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "content_posts" FORCE ROW LEVEL SECURITY;
