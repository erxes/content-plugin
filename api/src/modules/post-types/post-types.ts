import {
  compileFilter,
  escapeLike,
  type FilterFields,
  FilterParam,
} from '@erxes/plugin-sdk/filter';
import { ORPCError } from '@orpc/server';
import type { PluginMember } from '@erxes/plugin-sdk';
import { and, arrayOverlaps, count, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { uniqueViolation, type Tx } from '#/db/client.ts';
import { SYSTEM_POST_TYPES } from '#/db/enums.ts';
import { postTypeAccess } from '#/db/schema/post-type-access.ts';
import { POST_TYPE_CODE_INDEX, postTypes, posts } from '#/db/schema/posts.ts';
import { reads, writes } from '#/orpc.ts';
import { openWebsite, type Website } from '../access.ts';
import { type Actor, trackFields } from '../activity.ts';
import { recordActivity, recordChanges } from '../activity-log/record.ts';
import { Id, Name } from '../inputs.ts';
import { columnsOf, Removed } from '../outputs.ts';
import { allowedTypes } from '../post-scope.ts';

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
  .route({
    summary:
      "Lists a website's own post types, by search or filter; a member limited to some gets only theirs",
  })
  .input(
    z.object({
      websiteId: Id,
      search: z.string().trim().max(200).optional(),
      filter: FilterParam.optional(),
    }),
  )
  .output(z.array(PostType))
  .handler(async ({ input, context: { tx, member } }) => {
    await openWebsite(tx, member, input.websiteId);

    const allowed = await allowedTypes(tx, member, input.websiteId);
    const pattern = input.search ? `%${escapeLike(input.search)}%` : undefined;

    return tx
      .select(columns)
      .from(postTypes)
      .where(
        and(
          eq(postTypes.websiteId, input.websiteId),
          allowed ? inArray(postTypes.id, [...allowed]) : undefined,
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
      .orderBy(desc(postTypes.createdAt));
  });

/** The fields the activity log keeps the changes of. */
const TRACKED = trackFields<keyof z.infer<typeof PostType>>([
  'label',
  'pluralLabel',
  'code',
  'description',
  'isActive',
]);

/** The post type as the activity log names it. */
const objectOf = (row: Pick<z.infer<typeof PostType>, 'id' | 'websiteId' | 'label'>) => ({
  websiteId: row.websiteId,
  objectType: 'postType' as const,
  objectId: row.id,
  objectName: row.label,
});

/** The post type, on a website the member may open and among the types it limits them to. */
const openType = async (tx: Tx, member: PluginMember, id: string) => {
  const [type] = await tx.select(columns).from(postTypes).where(eq(postTypes.id, id));

  if (!type) throw new ORPCError('NOT_FOUND', { message: 'No such post type' });

  await openWebsite(tx, member, type.websiteId);

  const allowed = await allowedTypes(tx, member, type.websiteId);

  if (allowed && !allowed.has(id)) {
    throw new ORPCError('FORBIDDEN', { message: 'This post type is not one of yours' });
  }

  return type;
};

const get = reads(PERMISSIONS.view)
  .route({ summary: 'Returns one post type' })
  .input(z.object({ id: Id }))
  .output(PostType)
  .handler(async ({ input, context: { tx, member } }) => openType(tx, member, input.id));

export const NewPostType = PostTypeFields.extend({ code: Code, label: Name, pluralLabel: Name });

/** Creates a post type; `taken` is what to throw when the website already has its code. */
export const createPostType = async (
  tx: Tx,
  website: Website,
  input: z.infer<typeof NewPostType>,
  taken: () => Error,
  actor: Actor,
) => {
  const [type] = await tx
    .insert(postTypes)
    .values({ ...input, orgId: website.orgId, websiteId: website.id })
    .returning(columns)
    .catch(codeTaken(taken));

  if (!type) throw new ORPCError('INTERNAL_SERVER_ERROR');

  await recordActivity(tx, actor, [{ ...objectOf(type), action: 'created' }]);

  return type;
};

const create = writes(PERMISSIONS.manage)
  .route({
    summary:
      'Creates a post type on a website with a code, label and plural label; 409 when the website has the code already',
  })
  .errors(errors)
  .input(NewPostType.extend({ websiteId: Id }))
  .output(PostType)
  .handler(async ({ input: { websiteId, ...fields }, context: { tx, member }, errors: e }) =>
    createPostType(
      tx,
      await openWebsite(tx, member, websiteId),
      fields,
      () => e.POST_TYPE_CODE_TAKEN(),
      member,
    ),
  );

/** Posts store the type's id, so changing its code keeps them. */
const update = writes(PERMISSIONS.manage)
  .route({
    summary: 'Changes a post type; its posts keep it when its code changes',
  })
  .errors(errors)
  .input(PostTypeFields.extend({ id: Id }))
  .output(PostType)
  .handler(async ({ input: { id, ...fields }, context: { tx, member }, errors: e }) => {
    const existing = await openType(tx, member, id);

    const [type] = await tx
      .update(postTypes)
      .set(fields)
      .where(eq(postTypes.id, id))
      .returning(columns)
      .catch(codeTaken(() => e.POST_TYPE_CODE_TAKEN()));

    if (!type) throw new ORPCError('NOT_FOUND', { message: 'No such post type' });

    await recordChanges(tx, member, objectOf(type), { before: existing, after: type }, TRACKED);

    return type;
  });

const remove = writes(PERMISSIONS.manage)
  .route({ summary: 'Deletes a post type; 409 while posts of that type exist' })
  .errors(errors)
  .input(z.object({ id: Id }))
  .output(Removed)
  .handler(async ({ input, context: { tx, member }, errors: e }) => {
    const existing = await openType(tx, member, input.id);
    const { websiteId } = existing;

    const [used] = await tx.select({ value: count() }).from(posts).where(eq(posts.type, input.id));

    if (used?.value) throw e.POST_TYPE_IN_USE();

    await tx.delete(postTypes).where(eq(postTypes.id, input.id));
    await recordActivity(tx, member, [{ ...objectOf(existing), action: 'deleted' }]);
    // Members limited to it stay limited, to their other types or else to none.
    await tx
      .update(postTypeAccess)
      .set({ typeIds: sql`array_remove(${postTypeAccess.typeIds}, ${input.id})` })
      .where(
        and(
          eq(postTypeAccess.websiteId, websiteId),
          arrayOverlaps(postTypeAccess.typeIds, [input.id]),
        ),
      );

    return { id: input.id };
  });

export const postTypeProcedures = { list, get, create, update, remove };
