import {
  compileFilter,
  escapeLike,
  type FilterFields,
  FilterParam,
} from '@erxes/plugin-sdk/filter';
import { randomUUID } from 'node:crypto';
import { ORPCError } from '@orpc/server';
import { and, arrayContains, asc, eq, ilike, max, or } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { uniqueViolation, type Tx } from '#/db/client.ts';
import { FIELD_GROUP_CODE_INDEX, fieldGroups } from '#/db/schema/pages.ts';
import { Field, FieldGroupRules, RowField } from '#/db/schema/shapes.ts';
import { reads, writes } from '#/orpc.ts';
import { namedIn } from './rules.ts';
import { openWebsite, type Website } from '../access.ts';
import { type Actor, trackFields } from '../activity.ts';
import { recordActivity, recordChanges } from '../activity-log/record.ts';
import { Id, Name } from '../inputs.ts';
import { columnsOf, Removed } from '../outputs.ts';

/** The columns `rules` retired, which nothing reads, and the index column Postgres keeps. */
const {
  shownPostTypes: _shownPostTypes,
  postTypeIds: _postTypeIds,
  pageIds: _pageIds,
  categoryIds: _categoryIds,
  postIds: _postIds,
  ...columns
} = columnsOf(fieldGroups);

export const fieldGroupColumns = columns;

export const FieldGroup = createSelectSchema(fieldGroups, { rules: FieldGroupRules }).omit({
  orgId: true,
  shownPostTypes: true,
  postTypeIds: true,
  pageIds: true,
  categoryIds: true,
  postIds: true,
});

const Code = Field.shape.code;

const codesDiffer = (fields: { code: string }[]) =>
  new Set(fields.map((field) => field.code)).size === fields.length;

const withId = <T extends { id?: string }>(field: T) => ({
  ...field,
  id: field.id ?? randomUUID(),
});

/** Fields get ids once; a code is unique within its group, since websites read values by code. */
const Fields = z
  .array(
    Field.extend({
      id: Field.shape.id.optional(),
      fields: z
        .array(RowField.extend({ id: RowField.shape.id.optional() }))
        .max(50)
        .refine(codesDiffer, 'Two fields share a code')
        .default([]),
    }),
  )
  .max(200)
  .refine(codesDiffer, 'Two fields share a code')
  .transform((fields) =>
    fields.map((field) => ({
      ...withId(field),
      // Only a repeater has fields of its own.
      fields: field.type === 'repeater' ? field.fields.map(withId) : [],
    })),
  );

const GroupFields = z.object({
  label: Name.optional(),
  code: Code.optional(),
  parentId: Id.nullable().optional(),
  order: z.number().int().optional(),
  /** Where it shows: on a record that every rule of one group matches. */
  rules: FieldGroupRules.optional(),
  fields: Fields.optional(),
});

const errors = {
  FIELD_GROUP_CODE_TAKEN: {
    status: 409,
    message: 'Another field group on this website has this code',
  },
};

const codeTaken =
  (thrown: () => Error) =>
  (error: unknown): never => {
    if (uniqueViolation(error) === FIELD_GROUP_CODE_INDEX) throw thrown();

    throw error;
  };

/** What the custom fields list's filter bar narrows by. */
const FIELD_GROUP_FIELDS = {
  'subject.label': { type: 'text', expr: fieldGroups.label },
  'subject.code': { type: 'text', expr: fieldGroups.code },
  'subject.postTypeIds': { type: 'select', expr: fieldGroups.shownPostTypes, array: true },
  'subject.createdAt': { type: 'date', expr: fieldGroups.createdAt },
} satisfies FilterFields;

/** A website's groups, filtered to those shown on a post type, page, category or post. */
const list = reads(PERMISSIONS.view)
  .route({
    summary:
      "Lists a website's custom field groups, or only those whose rules name a post type, page, category or post",
  })
  .input(
    z.object({
      websiteId: Id,
      search: z.string().trim().max(200).optional(),
      filter: FilterParam.optional(),
      postType: Id.optional(),
      pageId: Id.optional(),
      categoryId: Id.optional(),
    }),
  )
  .output(z.array(FieldGroup))
  .handler(async ({ input, context: { tx, member } }) => {
    await openWebsite(tx, member, input.websiteId);

    const pattern = input.search ? `%${escapeLike(input.search)}%` : undefined;

    return tx
      .select(columns)
      .from(fieldGroups)
      .where(
        and(
          eq(fieldGroups.websiteId, input.websiteId),
          pattern
            ? or(ilike(fieldGroups.code, pattern), ilike(fieldGroups.label, pattern))
            : undefined,
          input.postType ? arrayContains(fieldGroups.shownPostTypes, [input.postType]) : undefined,
          namedIn(['page'], input.pageId),
          namedIn(['postCategory', 'category'], input.categoryId),
          compileFilter(FIELD_GROUP_FIELDS, input.filter, { me: member.userId }),
        ),
      )
      .orderBy(asc(fieldGroups.order), asc(fieldGroups.label));
  });

/** The fields the activity log keeps the changes of. */
const TRACKED = trackFields<keyof z.infer<typeof FieldGroup>>(
  ['label', 'code', 'parentId', 'order'],
  ['rules', 'fields'],
);

/** The field group as the activity log names it. */
const objectOf = (row: Pick<z.infer<typeof FieldGroup>, 'id' | 'websiteId' | 'label'>) => ({
  websiteId: row.websiteId,
  objectType: 'fieldGroup' as const,
  objectId: row.id,
  objectName: row.label,
});

const openGroup = async (tx: Tx, id: string) => {
  const [group] = await tx.select(columns).from(fieldGroups).where(eq(fieldGroups.id, id));

  if (!group) throw new ORPCError('NOT_FOUND', { message: 'No such field group' });

  return group;
};

const get = reads(PERMISSIONS.view)
  .route({ summary: 'Returns one custom field group with its fields' })
  .input(z.object({ id: Id }))
  .output(FieldGroup)
  .handler(async ({ input, context: { tx, member } }) => {
    const group = await openGroup(tx, input.id);

    await openWebsite(tx, member, group.websiteId);

    return group;
  });

export const NewFieldGroup = GroupFields.extend({ label: Name, code: Code });

/**
 * Creates a field group on a locked website; it goes last unless it says
 * where. `taken` is what to throw when the website already has its code.
 */
export const createFieldGroup = async (
  tx: Tx,
  website: Website,
  input: z.infer<typeof NewFieldGroup>,
  taken: () => Error,
  actor: Actor,
) => {
  const [last] = await tx
    .select({ order: max(fieldGroups.order) })
    .from(fieldGroups)
    .where(eq(fieldGroups.websiteId, website.id));

  const [group] = await tx
    .insert(fieldGroups)
    .values({
      ...input,
      order: input.order ?? (last?.order ?? 0) + 1,
      orgId: website.orgId,
      websiteId: website.id,
    })
    .returning(columns)
    .catch(codeTaken(taken));

  if (!group) throw new ORPCError('INTERNAL_SERVER_ERROR');

  await recordActivity(tx, actor, [{ ...objectOf(group), action: 'created' }]);

  return group;
};

const create = writes(PERMISSIONS.manage)
  .route({
    summary:
      'Creates a custom field group on a website, shown where its `rules` match; it goes last unless `order` says where',
  })
  .errors(errors)
  .input(NewFieldGroup.extend({ websiteId: Id }))
  .output(FieldGroup)
  .handler(async ({ input: { websiteId, ...fields }, context: { tx, member }, errors: e }) =>
    createFieldGroup(
      tx,
      await openWebsite(tx, member, websiteId, { lock: true }),
      fields,
      () => e.FIELD_GROUP_CODE_TAKEN(),
      member,
    ),
  );

const update = writes(PERMISSIONS.manage)
  .route({
    summary: "Changes a custom field group's label, code, fields, order or where it shows",
  })
  .errors(errors)
  .input(GroupFields.extend({ id: Id }))
  .output(FieldGroup)
  .handler(async ({ input: { id, ...fields }, context: { tx, member }, errors: e }) => {
    const existing = await openGroup(tx, id);

    await openWebsite(tx, member, existing.websiteId);

    const [group] = await tx
      .update(fieldGroups)
      .set(fields)
      .where(eq(fieldGroups.id, id))
      .returning(columns)
      .catch(codeTaken(() => e.FIELD_GROUP_CODE_TAKEN()));

    if (!group) throw new ORPCError('NOT_FOUND', { message: 'No such field group' });

    await recordChanges(tx, member, objectOf(group), { before: existing, after: group }, TRACKED);

    return group;
  });

const remove = writes(PERMISSIONS.manage)
  .route({ summary: 'Deletes a custom field group' })
  .input(z.object({ id: Id }))
  .output(Removed)
  .handler(async ({ input, context: { tx, member } }) => {
    const existing = await openGroup(tx, input.id);

    await openWebsite(tx, member, existing.websiteId);
    await tx.delete(fieldGroups).where(eq(fieldGroups.id, input.id));
    await recordActivity(tx, member, [{ ...objectOf(existing), action: 'deleted' }]);

    return { id: input.id };
  });

export const fieldGroupProcedures = { list, get, create, update, remove };
