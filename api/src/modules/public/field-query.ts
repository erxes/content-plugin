import { ORPCError } from '@orpc/server';
import { and, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import type { Tx } from '#/db/client.ts';
import type { FieldType } from '#/db/enums.ts';
import { posts } from '#/db/schema/posts.ts';
import type { Field } from '#/db/schema/shapes.ts';
import { translations } from '#/db/schema/translations.ts';
import type { Website } from '../access.ts';
import { websiteFieldGroups } from './present.ts';

const Value = z.string().max(500);

/**
 * `fields[job][city]=Darkhan`: posts whose custom field `city`, in the group `job`, holds the
 * value. `fields[job][city][]=Darkhan&fields[job][city][]=Erdenet` takes any of them; several
 * fields must all match.
 */
export const FieldQuery = z
  .record(z.string(), z.record(z.string(), z.union([Value, z.array(Value).min(1).max(50)])))
  .refine(
    (groups) =>
      Object.values(groups).reduce((sum, group) => sum + Object.keys(group).length, 0) < 11,
    'Up to 10 fields',
  );

type FieldQuery = z.infer<typeof FieldQuery>;

/** Fields that hold a list, which matches when the value is in it. */
const LISTS = new Set<FieldType>(['multiselect', 'checkbox', 'products', 'posts', 'pages']);

/** Fields a value in an address can't name. */
const UNSEARCHABLE = new Set<FieldType>([
  'daterange',
  'file',
  'image',
  'gallery',
  'richtext',
  'spreadsheet',
  'repeater',
]);

/** The value as the field's type stores it. */
const storedAs = (field: Field, value: string) => {
  if (field.type === 'number') return Number(value);

  if (field.type === 'boolean') return value === 'true';

  return LISTS.has(field.type) ? [value] : value;
};

/** Posts holding the value; in another language, by the translation's own fields when it has any. */
const holds = (field: Field, value: string, language: string | undefined): SQL | undefined => {
  const wanted = JSON.stringify([{ field: field.id, value: storedAs(field, value) }]);
  const inPost = sql`${posts.customFieldsData} @> ${wanted}::jsonb`;

  if (!language) return inPost;

  return or(
    inPost,
    sql`exists (select 1 from ${translations} t where t.object_type = 'post'
      and t.object_id = ${posts.id} and t.language = ${language}
      and t.custom_fields_data @> ${wanted}::jsonb)`,
  );
};

/** The posts whose custom fields match; a field the website doesn't have is refused by its name. */
export const matchesFields = async (
  tx: Tx,
  website: Website,
  query: FieldQuery,
  language: string | undefined,
) => {
  const groups = await websiteFieldGroups(tx, website.id);

  const asked = Object.entries(query).flatMap(([group, fields]) =>
    Object.entries(fields).map(([code, value]) => ({ group, code, values: [value].flat() })),
  );

  return and(
    ...asked.map(({ group, code, values }) => {
      const field = groups
        .find((each) => each.code === group)
        ?.fields.find((each) => each.code === code);

      if (!field || UNSEARCHABLE.has(field.type)) {
        throw new ORPCError('BAD_REQUEST', {
          message: `Posts can't be found by the custom field ${group}.${code}`,
        });
      }

      return or(...values.map((value) => holds(field, value, language)));
    }),
  );
};
