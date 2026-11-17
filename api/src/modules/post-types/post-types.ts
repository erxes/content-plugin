import { listOf } from '@erxes/core-contract';
import {
  compileFilter,
  escapeLike,
  type FilterFields,
  FilterParam,
} from '@erxes/plugin-sdk/filter';
import { ORPCError } from '@orpc/server';
import { and, count, desc, eq, ilike, or } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { uniqueViolation, type Tx } from '#/db/client.ts';
import { SYSTEM_POST_TYPES } from '#/db/enums.ts';
import { POST_TYPE_CODE_INDEX, postTypes, posts } from '#/db/schema/posts.ts';
import { reads, writes } from '#/orpc.ts';
import { openWebsite, type Website } from '../access.ts';
import { Id, Name } from '../inputs.ts';
import { columnsOf, Removed } from '../outputs.ts';
import { checkRoom, LIST_MAX } from '../whole-list.ts';

const columns = columnsOf(postTypes);

export const postTypeColumns = columns;

export const PostType = createSelectSchema(postTypes).omit({ orgId: true });

const Code = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[a-zA-Z0-9_]+$/u, 'Letters, digits and _ only')
  .refine(
    (code) => !(SYSTEM_POST_TYPES as readonly string[]).includes(code),
    'post, page and category are built in',
  );

const PostTypeFields = z.object({
  code: Code.optional(),
  label: Name.optional(),
  pluralLabel: Name.optional(),
  description: z.string().max(5000).optional(),
  isActive: z.boolean().optional(),
});

const errors = {
  POST_TYPE_CODE_TAKEN: { status: 409, message: 'Another post type on this website has this code' },
  POST_TYPE_IN_USE: { status: 409, message: 'Posts of this type exist: delete or move them first' },
};

const codeTaken =
  (thrown: () => Error) =>
  (error: unknown): never => {
    if (uniqueViolation(error) === POST_TYPE_CODE_INDEX) throw thrown();

    throw error;
  };

/** What the post types list's filter bar narrows by. */
const POST_TYPE_FIELDS = {
  'subject.label': { type: 'text', expr: postTypes.label },
  'subject.code': { type: 'text', expr: postTypes.code },
  'subject.isActive': { type: 'boolean', expr: postTypes.isActive },
  'subject.createdAt': { type: 'date', expr: postTypes.createdAt },
} satisfies FilterFields;

const list = reads(PERMISSIONS.view)
  .input(
    z.object({
      websiteId: Id,
      search: z.string().trim().max(200).optional(),
      filter: FilterParam.optional(),
    }),
  )
  .output(listOf(PostType))
  .handler(async ({ input, context: { tx, member } }) => {
    await openWebsite(tx, member, input.websiteId);

    const pattern = input.search ? `%${escapeLike(input.search)}%` : undefined;

    const data = await tx
      .select(columns)
      .from(postTypes)
      .where(
        and(
          eq(postTypes.websiteId, input.websiteId),
          pattern
            ? or(
                ilike(postTypes.code, pattern),
                ilike(postTypes.label, pattern),
                ilike(postTypes.pluralLabel, pattern),
              )
            : undefined,
          compileFilter(POST_TYPE_FIELDS, input.filter, { me: member.userId }),
        ),
      )
      .orderBy(desc(postTypes.createdAt))
      .limit(LIST_MAX);

    return { data };
  });

const openType = async (tx: Tx, id: string) => {
  const [type] = await tx.select(columns).from(postTypes).where(eq(postTypes.id, id));

  if (!type) throw new ORPCError('NOT_FOUND', { message: 'No such post type' });

  return type;
};

const get = reads(PERMISSIONS.view)
  .input(z.object({ id: Id }))
  .output(PostType)
  .handler(async ({ input, context: { tx, member } }) => {
    const type = await openType(tx, input.id);

    await openWebsite(tx, member, type.websiteId);

    return type;
  });

export const NewPostType = PostTypeFields.extend({ code: Code, label: Name, pluralLabel: Name });

/** Creates a post type; `taken` is what to throw when the website already has its code. */
export const createPostType = async (
  tx: Tx,
  website: Website,
  input: z.infer<typeof NewPostType>,
  taken: () => Error,
) => {
  await checkRoom(tx, postTypes, website.id);

  const [type] = await tx
    .insert(postTypes)
    .values({ ...input, orgId: website.orgId, websiteId: website.id })
    .returning(columns)
    .catch(codeTaken(taken));

  if (!type) throw new ORPCError('INTERNAL_SERVER_ERROR');

  return type;
};

const create = writes(PERMISSIONS.manage)
  .errors(errors)
  .input(NewPostType.extend({ websiteId: Id }))
  .output(PostType)
  .handler(async ({ input: { websiteId, ...fields }, context: { tx, member }, errors: e }) =>
    createPostType(tx, await openWebsite(tx, member, websiteId, { lock: true }), fields, () =>
      e.POST_TYPE_CODE_TAKEN(),
    ),
  );

/** Posts store the type's id, so changing its code keeps them. */
const update = writes(PERMISSIONS.manage)
  .errors(errors)
  .input(PostTypeFields.extend({ id: Id }))
  .output(PostType)
  .handler(async ({ input: { id, ...fields }, context: { tx, member }, errors: e }) => {
    const existing = await openType(tx, id);

    await openWebsite(tx, member, existing.websiteId);

    const [type] = await tx
      .update(postTypes)
      .set(fields)
      .where(eq(postTypes.id, id))
      .returning(columns)
      .catch(codeTaken(() => e.POST_TYPE_CODE_TAKEN()));

    if (!type) throw new ORPCError('NOT_FOUND', { message: 'No such post type' });

    return type;
  });

const remove = writes(PERMISSIONS.manage)
  .errors(errors)
  .input(z.object({ id: Id }))
  .output(Removed)
  .handler(async ({ input, context: { tx, member }, errors: e }) => {
    const existing = await openType(tx, input.id);

    await openWebsite(tx, member, existing.websiteId);

    const [used] = await tx.select({ value: count() }).from(posts).where(eq(posts.type, input.id));

    if (used?.value) throw e.POST_TYPE_IN_USE();

    await tx.delete(postTypes).where(eq(postTypes.id, input.id));

    return { id: input.id };
  });

export const postTypeProcedures = { list, get, create, update, remove };
