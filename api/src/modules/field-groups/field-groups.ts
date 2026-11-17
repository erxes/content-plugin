import { listOf } from '@erxes/core-contract';
import {
  compileFilter,
  escapeLike,
  type FilterFields,
  FilterParam,
} from '@erxes/plugin-sdk/filter';
import { randomUUID } from 'node:crypto';
import { ORPCError } from '@orpc/server';
import { and, asc, eq, ilike, max, or, sql } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { uniqueViolation, type Tx } from '#/db/client.ts';
import { FIELD_TYPES } from '#/db/enums.ts';
import { FIELD_GROUP_CODE_INDEX, fieldGroups } from '#/db/schema/pages.ts';
import { reads, writes } from '#/orpc.ts';
import { openWebsite, type Website } from '../access.ts';
import { Id, Ids, Name } from '../inputs.ts';
import { columnsOf, Removed } from '../outputs.ts';
import { checkRoom, LIST_MAX } from '../whole-list.ts';

const columns = columnsOf(fieldGroups);

export const fieldGroupColumns = columns;

export const FieldGroup = createSelectSchema(fieldGroups).omit({ orgId: true });

const Code = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[a-zA-Z0-9_]+$/u, 'Letters, digits and _ only');

const FieldInput = z.object({
  id: z.string().max(100).optional(),
  label: Name,
  code: Code,
  type: z.enum(FIELD_TYPES).default('text'),
  description: z.string().max(5000).default(''),
  isRequired: z.boolean().default(false),
  options: z.array(z.string().max(500)).max(500).default([]),
});

/** Fields get ids once; a code is unique within its group, since websites read values by code. */
const Fields = z
  .array(FieldInput)
  .max(200)
  .refine(
    (fields) => new Set(fields.map((f) => f.code)).size === fields.length,
    'Two fields share a code',
  )
  .transform((fields) => fields.map((field) => ({ ...field, id: field.id ?? randomUUID() })));

const GroupFields = z.object({
  label: Name.optional(),
  code: Code.optional(),
  parentId: Id.nullable().optional(),
  order: z.number().int().optional(),
  /** `post`, `page`, `category` or a post type's id. */
  postTypeIds: Ids.optional(),
  pageIds: Ids.optional(),
  categoryIds: Ids.optional(),
  postIds: Ids.optional(),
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

const has = (column: unknown, id: string | undefined) =>
  id ? sql`${id} = any(${column})` : undefined;

/** What the custom fields list's filter bar narrows by. */
const FIELD_GROUP_FIELDS = {
  'subject.label': { type: 'text', expr: fieldGroups.label },
  'subject.code': { type: 'text', expr: fieldGroups.code },
  'subject.postTypeIds': { type: 'select', expr: fieldGroups.postTypeIds, array: true },
  'subject.createdAt': { type: 'date', expr: fieldGroups.createdAt },
} satisfies FilterFields;

/** A website's groups, filtered to those shown on a post type, page, category or post. */
const list = reads(PERMISSIONS.view)
  .input(
    z.object({
      websiteId: Id,
      search: z.string().trim().max(200).optional(),
      filter: FilterParam.optional(),
      postType: Id.optional(),
      pageId: Id.optional(),
      categoryId: Id.optional(),
      postId: Id.optional(),
    }),
  )
  .output(listOf(FieldGroup))
  .handler(async ({ input, context: { tx, member } }) => {
    await openWebsite(tx, member, input.websiteId);

    const pattern = input.search ? `%${escapeLike(input.search)}%` : undefined;

    const data = await tx
      .select(columns)
      .from(fieldGroups)
      .where(
        and(
          eq(fieldGroups.websiteId, input.websiteId),
          pattern
            ? or(ilike(fieldGroups.code, pattern), ilike(fieldGroups.label, pattern))
            : undefined,
          has(fieldGroups.postTypeIds, input.postType),
          has(fieldGroups.pageIds, input.pageId),
          has(fieldGroups.categoryIds, input.categoryId),
          has(fieldGroups.postIds, input.postId),
          compileFilter(FIELD_GROUP_FIELDS, input.filter, { me: member.userId }),
        ),
      )
      .orderBy(asc(fieldGroups.order), asc(fieldGroups.label))
      .limit(LIST_MAX);

    return { data };
  });

const openGroup = async (tx: Tx, id: string) => {
  const [group] = await tx.select(columns).from(fieldGroups).where(eq(fieldGroups.id, id));

  if (!group) throw new ORPCError('NOT_FOUND', { message: 'No such field group' });

  return group;
};

const get = reads(PERMISSIONS.view)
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
) => {
  await checkRoom(tx, fieldGroups, website.id);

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

  return group;
};

const create = writes(PERMISSIONS.manage)
  .errors(errors)
  .input(NewFieldGroup.extend({ websiteId: Id }))
  .output(FieldGroup)
  .handler(async ({ input: { websiteId, ...fields }, context: { tx, member }, errors: e }) =>
    createFieldGroup(tx, await openWebsite(tx, member, websiteId, { lock: true }), fields, () =>
      e.FIELD_GROUP_CODE_TAKEN(),
    ),
  );

const update = writes(PERMISSIONS.manage)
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

    return group;
  });

const remove = writes(PERMISSIONS.manage)
  .input(z.object({ id: Id }))
  .output(Removed)
  .handler(async ({ input, context: { tx, member } }) => {
    const existing = await openGroup(tx, input.id);

    await openWebsite(tx, member, existing.websiteId);
    await tx.delete(fieldGroups).where(eq(fieldGroups.id, input.id));

    return { id: input.id };
  });

export const fieldGroupProcedures = { list, get, create, update, remove };
