import { getTableColumns, sql } from 'drizzle-orm';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';
import type { Tx } from '#/db/client.ts';
import { TRANSLATABLE, type Translatable } from '#/db/enums.ts';
import { menuItems, pages } from '#/db/schema/pages.ts';
import { categories, posts, tags } from '#/db/schema/posts.ts';
import { translations } from '#/db/schema/translations.ts';
import { FIELD_MAP, type TranslationField } from './fields.ts';
import { inOrder } from '#/sequence.ts';

interface Source {
  table: PgTable & { id: PgColumn; websiteId: PgColumn };
  columns: Record<string, PgColumn>;
}

const SOURCES: Record<Translatable, Source> = {
  post: { table: posts, columns: getTableColumns(posts) },
  category: { table: categories, columns: getTableColumns(categories) },
  tag: { table: tags, columns: getTableColumns(tags) },
  page: { table: pages, columns: getTableColumns(pages) },
  menu: { table: menuItems, columns: getTableColumns(menuItems) },
};

const TRANSLATION_COLUMNS: Record<TranslationField, PgColumn> = {
  title: translations.title,
  content: translations.content,
  excerpt: translations.excerpt,
  slug: translations.slug,
  seoTitle: translations.seoTitle,
  seoDescription: translations.seoDescription,
  customFieldsData: translations.customFieldsData,
};

const EMPTY: Record<TranslationField, ReturnType<typeof sql>> = {
  title: sql`''`,
  content: sql`''`,
  excerpt: sql`''`,
  slug: sql`''`,
  seoTitle: sql`''`,
  seoDescription: sql`''`,
  customFieldsData: sql`'[]'::jsonb`,
};

/** The database name of a column: the schema uses `casing: 'snake_case'`. */
const snake = (name: string) => name.replaceAll(/[A-Z]/gu, (char) => `_${char.toLowerCase()}`);

const rehomeOne = async (
  tx: Tx,
  objectType: Translatable,
  websiteId: string,
  from: string,
  to: string,
) => {
  const { table, columns } = SOURCES[objectType];

  const pairs = FIELD_MAP[objectType].flatMap(([base, field]) => {
    const column = columns[base];

    return column ? [{ column, field }] : [];
  });

  const translationCols = sql.join(
    pairs.map(({ field }) => sql.identifier(snake(TRANSLATION_COLUMNS[field].name))),
    sql`, `,
  );

  // 1. The old default's text stays reachable as a translation.
  await tx.execute(sql`
    insert into ${translations} (id, org_id, website_id, object_type, object_id, language, ${translationCols})
    select gen_random_uuid()::text, org_id, website_id, ${objectType}, id, ${from}, ${sql.join(
      pairs.map(({ column }) => column),
      sql`, `,
    )}
    from ${table} where ${table.websiteId} = ${websiteId}
    on conflict (org_id, object_type, object_id, language) do update set ${sql.join(
      pairs.map(({ field }) => {
        const name = sql.identifier(snake(TRANSLATION_COLUMNS[field].name));

        return sql`${name} = excluded.${name}`;
      }),
      sql`, `,
    )}, updated_at = now()`);

  // 2. The new default's text moves into the row. A column it left empty
  //    becomes empty: the old default's text must not show as the new language.
  await tx.execute(sql`
    update ${table} set ${sql.join(
      pairs.map(({ column, field }) => {
        const value = TRANSLATION_COLUMNS[field];

        const moved = sql`(
          select ${value} from ${translations}
          where object_type = ${objectType} and object_id = ${table.id} and language = ${to}
        )`;

        // Every object keeps an address: one the new language has none for stays as it is.
        return field === 'slug'
          ? sql`slug = coalesce(nullif(${moved}, ''), ${table}.slug)`
          : sql`${sql.identifier(snake(column.name))} = coalesce(${moved}, ${EMPTY[field]})`;
      }),
      sql`, `,
    )}
    where ${table.websiteId} = ${websiteId}`);

  // 3. Its translation is now the row itself.
  await tx.execute(sql`
    delete from ${translations}
    where website_id = ${websiteId} and object_type = ${objectType} and language = ${to}`);
};

/**
 * Moves a website's content when its default language changes, so nothing
 * disappears: the old default becomes a translation and the new language's
 * translations become the base rows. One transaction, so a failure changes nothing.
 */
export const rehomeContent = async (tx: Tx, websiteId: string, from: string, to: string) => {
  await inOrder(TRANSLATABLE, (objectType) => rehomeOne(tx, objectType, websiteId, from, to));
};
