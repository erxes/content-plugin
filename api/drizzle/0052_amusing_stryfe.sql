CREATE TABLE "content_file_folders" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"name" text NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content_file_scans" (
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"source" text NOT NULL,
	"after_id" text DEFAULT '' NOT NULL,
	CONSTRAINT "content_file_scans_pkey" PRIMARY KEY("org_id","website_id","source")
);
--> statement-breakpoint
CREATE TABLE "content_file_uses" (
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"file_id" text NOT NULL,
	"object_type" text NOT NULL,
	"object_id" text NOT NULL,
	"language" text NOT NULL,
	"listed" boolean DEFAULT false NOT NULL,
	CONSTRAINT "content_file_uses_pkey" PRIMARY KEY("org_id","file_id","object_type","object_id","language")
);
--> statement-breakpoint
CREATE TABLE "content_files" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"website_id" text NOT NULL,
	"file_id" text NOT NULL,
	"url" text NOT NULL,
	"folder_id" text,
	"name" text NOT NULL,
	"content_type" text NOT NULL,
	"kind" text GENERATED ALWAYS AS (case
    when content_type like 'image/%' then 'image'
    when content_type like 'video/%' then 'video'
    when content_type like 'audio/%' then 'audio'
    when content_type like 'text/%' or content_type like 'application/pdf%'
      or content_type like '%document%' or content_type like '%word%'
      or content_type like '%excel%' or content_type like '%sheet%'
      or content_type like '%powerpoint%' or content_type like '%presentation%' then 'document'
    else 'other'
  end) STORED NOT NULL,
	"size" bigint NOT NULL,
	"alt" text DEFAULT '' NOT NULL,
	"caption" text DEFAULT '' NOT NULL,
	"credit" text DEFAULT '' NOT NULL,
	"uploaded_by" text,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "content_file_folders" ADD CONSTRAINT "content_file_folders_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_file_scans" ADD CONSTRAINT "content_file_scans_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_file_uses" ADD CONSTRAINT "content_file_uses_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_files" ADD CONSTRAINT "content_files_website_fkey" FOREIGN KEY ("org_id","website_id") REFERENCES "public"."content_websites"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_files" ADD CONSTRAINT "content_files_folder_fkey" FOREIGN KEY ("folder_id") REFERENCES "public"."content_file_folders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "content_file_folders_website_name_key" ON "content_file_folders" USING btree ("org_id","website_id",lower("name"));--> statement-breakpoint
CREATE INDEX "content_file_uses_object_idx" ON "content_file_uses" USING btree ("org_id","object_type","object_id","language");--> statement-breakpoint
CREATE INDEX "content_file_uses_unlisted_idx" ON "content_file_uses" USING btree ("org_id","website_id","file_id") WHERE not "content_file_uses"."listed";--> statement-breakpoint
CREATE UNIQUE INDEX "content_files_website_file_key" ON "content_files" USING btree ("org_id","website_id","file_id");--> statement-breakpoint
CREATE INDEX "content_files_website_created_idx" ON "content_files" USING btree ("org_id","website_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "content_files_folder_idx" ON "content_files" USING btree ("org_id","folder_id") WHERE "content_files"."folder_id" is not null;--> statement-breakpoint
-- The core files a saved row holds, by the addresses in it (`…/files/<id>/download`), kept in
-- content_file_uses. The page images drawn from a PDF are left out: they are the PDF's own.
CREATE FUNCTION content_index_files(p_table text, r jsonb) RETURNS integer
LANGUAGE plpgsql AS $$
DECLARE
  is_translation constant boolean := p_table = 'content_translations';
  v_type constant text := CASE p_table
    WHEN 'content_translations' THEN r ->> 'object_type'
    WHEN 'content_posts' THEN 'post'
    WHEN 'content_pages' THEN 'page'
    WHEN 'content_categories' THEN 'category'
    WHEN 'content_menu_items' THEN 'menu'
    WHEN 'content_banners' THEN 'banner'
    WHEN 'content_websites' THEN 'website'
  END;
  v_object constant text := CASE WHEN is_translation THEN r ->> 'object_id' ELSE r ->> 'id' END;
  v_language constant text := CASE WHEN is_translation THEN r ->> 'language' ELSE '' END;
  v_files constant text[] := ARRAY(
    SELECT DISTINCT m[1]
    FROM regexp_matches(
      ((r - 'search_vector') #- '{pdf_attachment,pages}')::text,
      '/files/([A-Za-z0-9_-]{1,100})/download', 'g'
    ) m
  );
BEGIN
  DELETE FROM content_file_uses
  WHERE org_id = r ->> 'org_id' AND object_type = v_type AND object_id = v_object
    AND language = v_language AND file_id <> ALL (v_files);

  INSERT INTO content_file_uses (org_id, website_id, file_id, object_type, object_id, language)
  SELECT r ->> 'org_id', coalesce(r ->> 'website_id', r ->> 'id'), f, v_type, v_object, v_language
  FROM unnest(v_files) f
  ON CONFLICT DO NOTHING;

  RETURN cardinality(v_files);
END $$;--> statement-breakpoint
CREATE FUNCTION content_files_saved() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM content_index_files(TG_TABLE_NAME, to_jsonb(NEW));
  RETURN NULL;
END $$;--> statement-breakpoint
-- A record deleted forever uses no files; its translations' triggers drop theirs.
CREATE FUNCTION content_files_deleted() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM content_index_files(
    TG_TABLE_NAME,
    jsonb_strip_nulls(jsonb_build_object(
      'org_id', to_jsonb(OLD) -> 'org_id', 'id', to_jsonb(OLD) -> 'id',
      'object_type', to_jsonb(OLD) -> 'object_type', 'object_id', to_jsonb(OLD) -> 'object_id',
      'language', to_jsonb(OLD) -> 'language'
    ))
  );
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER content_posts_files_saved AFTER INSERT OR UPDATE OF content, excerpt, thumbnail, images, video, audio, documents, attachments, pdf_attachment, seo_image, video_url, custom_fields_data ON "content_posts" FOR EACH ROW EXECUTE FUNCTION content_files_saved();--> statement-breakpoint
CREATE TRIGGER content_posts_files_deleted AFTER DELETE ON "content_posts" FOR EACH ROW EXECUTE FUNCTION content_files_deleted();--> statement-breakpoint
CREATE TRIGGER content_pages_files_saved AFTER INSERT OR UPDATE OF content, description, cover_image, page_items, thumbnail, images, video, audio, documents, attachments, pdf_attachment, seo_image, video_url, custom_fields_data ON "content_pages" FOR EACH ROW EXECUTE FUNCTION content_files_saved();--> statement-breakpoint
CREATE TRIGGER content_pages_files_deleted AFTER DELETE ON "content_pages" FOR EACH ROW EXECUTE FUNCTION content_files_deleted();--> statement-breakpoint
CREATE TRIGGER content_categories_files_saved AFTER INSERT OR UPDATE OF description, seo_image, custom_fields_data ON "content_categories" FOR EACH ROW EXECUTE FUNCTION content_files_saved();--> statement-breakpoint
CREATE TRIGGER content_categories_files_deleted AFTER DELETE ON "content_categories" FOR EACH ROW EXECUTE FUNCTION content_files_deleted();--> statement-breakpoint
CREATE TRIGGER content_menu_items_files_saved AFTER INSERT OR UPDATE OF url, icon ON "content_menu_items" FOR EACH ROW EXECUTE FUNCTION content_files_saved();--> statement-breakpoint
CREATE TRIGGER content_menu_items_files_deleted AFTER DELETE ON "content_menu_items" FOR EACH ROW EXECUTE FUNCTION content_files_deleted();--> statement-breakpoint
CREATE TRIGGER content_banners_files_saved AFTER INSERT OR UPDATE OF image, mobile_image, html, link ON "content_banners" FOR EACH ROW EXECUTE FUNCTION content_files_saved();--> statement-breakpoint
CREATE TRIGGER content_banners_files_deleted AFTER DELETE ON "content_banners" FOR EACH ROW EXECUTE FUNCTION content_files_deleted();--> statement-breakpoint
CREATE TRIGGER content_websites_files_saved AFTER INSERT OR UPDATE OF meta_image, site_logo, favicon, watermark, custom_scripts ON "content_websites" FOR EACH ROW EXECUTE FUNCTION content_files_saved();--> statement-breakpoint
CREATE TRIGGER content_translations_files_saved AFTER INSERT OR UPDATE OF content, excerpt, custom_fields_data ON "content_translations" FOR EACH ROW EXECUTE FUNCTION content_files_saved();--> statement-breakpoint
CREATE TRIGGER content_translations_files_deleted AFTER DELETE ON "content_translations" FOR EACH ROW EXECUTE FUNCTION content_files_deleted();--> statement-breakpoint
-- The files job reads what every website saved before now, a batch at a time.
ALTER TABLE "content_websites" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
INSERT INTO "content_file_scans" ("org_id", "website_id", "source")
SELECT w."org_id", w."id", s FROM "content_websites" w,
  unnest(ARRAY['websites', 'pages', 'categories', 'menu_items', 'banners', 'posts', 'translations']) s;--> statement-breakpoint
ALTER TABLE "content_websites" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
SELECT core_enable_tenant_rls('content_file_folders');--> statement-breakpoint
SELECT core_enable_tenant_rls('content_files');--> statement-breakpoint
SELECT core_enable_tenant_rls('content_file_uses');--> statement-breakpoint
SELECT core_enable_tenant_rls('content_file_scans');--> statement-breakpoint
-- Managing the media library is a right of its own. Every role that approves posts gets it; the
-- table owner grants it across organisations.
ALTER TABLE "content_roles" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
UPDATE "content_roles" SET "permissions" = array_append("permissions", 'content.file.manage'), "updated_at" = now() WHERE 'content.post.approve' = ANY("permissions") AND NOT 'content.file.manage' = ANY("permissions");--> statement-breakpoint
ALTER TABLE "content_roles" FORCE ROW LEVEL SECURITY;
