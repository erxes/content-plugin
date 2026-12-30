import { type Column, sql } from 'drizzle-orm';
import { index, jsonb, text, uniqueIndex } from 'drizzle-orm/pg-core';
import { createdAt, id, orgId, updatedAt, websiteId } from '../columns.ts';
import { TRANSLATABLE } from '../enums.ts';
import { table } from '../table.ts';
import { joinedText, namesFiles } from './references.ts';
import type { CustomFieldValue } from './shapes.ts';
import { websiteRef } from './website-ref.ts';

type TranslationReferenceColumns = Record<'content' | 'customFieldsData', Column>;

/** What a translation names, as one text: its content and custom fields. */
export const translationReferences = (t: TranslationReferenceColumns) =>
  joinedText([t.content, t.customFieldsData]);

export const TRANSLATION_KEY = 'content_translations_object_language_key';

/**
 * A post, category, tag, page or menu entry in a language other than its
 * website's default. `title` holds a post's title, a category's, tag's or
 * page's name and a menu entry's label; `content` a post's content or a
 * category's or page's description. Deleting the object deletes these.
 */
export const translations = table(
  'translations',
  {
    id: id(),
    orgId: orgId(),
    websiteId: websiteId(),
    objectType: text({ enum: TRANSLATABLE }).notNull(),
    objectId: text().notNull(),
    language: text().notNull(),
    title: text().notNull().default(''),
    content: text().notNull().default(''),
    excerpt: text().notNull().default(''),
    /** The object's address in this language; empty: the object's own. */
    slug: text().notNull().default(''),
    seoTitle: text().notNull().default(''),
    seoDescription: text().notNull().default(''),
    customFieldsData: jsonb().$type<CustomFieldValue[]>().notNull().default([]),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    websiteRef('content_translations_website_fkey', t),
    uniqueIndex(TRANSLATION_KEY).on(t.orgId, t.objectType, t.objectId, t.language),
    /** What a language's address opens (`slugs.ts`). */
    index('content_translations_slug_idx')
      .on(t.orgId, t.websiteId, t.objectType, t.slug)
      .where(sql`${t.slug} <> ''`),
    /** Which shown translations name a core file (`public/published.ts`). */
    index('content_translations_files_idx')
      .using('gin', sql`${translationReferences(t)} gin_trgm_ops`)
      .where(namesFiles(translationReferences(t))),
  ],
);
