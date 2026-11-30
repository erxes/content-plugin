import { ORPCError } from '@orpc/server';
import { eq, max } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { type Tx, uniqueViolation } from '#/db/client.ts';
import { POST_STATUSES, REACTIONS } from '#/db/enums.ts';
import { POST_SLUG_INDEX, posts } from '#/db/schema/posts.ts';
import { writes } from '#/orpc.ts';
import { openWebsite, type Website } from '../access.ts';
import { Id, Imported } from '../inputs.ts';
import { saveTranslations } from '../translations/fields.ts';
import { Post, postColumns, typeIdOf } from './query.ts';
import { checkTerms, excerptOf, PostFields } from './service.ts';

const ImportedPost = PostFields.omit({ slug: true, notifySubscribers: true }).extend({
  ...Imported,
  title: z.string().trim().min(1).max(1000),
  status: z.enum(POST_STATUSES).default('draft'),
  /** When it went live; a published or archived post without one went live when it was made. */
  publishedAt: z.coerce.date().nullable().optional(),
  viewCount: z.number().int().min(0).default(0),
  reactionCounts: z.partialRecord(z.enum(REACTIONS), z.number().int().min(0)).default({}),
  /** The author as a core member id, when they are a member here. */
  authorId: Id.nullable().default(null),
  /** The author's name on the old site, shown when they are not a member here. */
  authorName: z.string().trim().min(1).max(200).nullable().default(null),
  /** Off unless asked: the old site reached its followers already. */
  notifySubscribers: z.boolean().default(false),
});

type ImportedPost = z.output<typeof ImportedPost>;

const wentLive = (post: Pick<ImportedPost, 'publishedAt' | 'status' | 'createdAt'>) =>
  post.publishedAt ??
  (post.status === 'published' || post.status === 'archived' ? post.createdAt : null);

/** Writes the post on the locked website; a slug the website has already is refused, not suffixed. */
const insertPost = async (
  tx: Tx,
  website: Website,
  { id, websiteId: _website, translations, type, ...fields }: ImportedPost,
) => {
  await checkTerms(tx, website.id, fields);

  const [last] = await tx
    .select({ number: max(posts.number) })
    .from(posts)
    .where(eq(posts.websiteId, website.id));

  const publishedAt = wentLive(fields);

  const inserted = await tx
    .insert(posts)
    .values({
      ...fields,
      id,
      orgId: website.orgId,
      websiteId: website.id,
      type: await typeIdOf(tx, website.id, type ?? 'post'),
      number: (last?.number ?? 0) + 1,
      excerpt: fields.excerpt || (fields.content ? excerptOf(fields.content) : ''),
      authorKind: 'member',
      featuredAt: fields.featured ? (publishedAt ?? fields.createdAt) : null,
      publishedAt,
      updatedAt: fields.updatedAt ?? fields.createdAt,
    })
    .onConflictDoNothing({ target: posts.id })
    .returning(postColumns)
    .catch((error: unknown) => {
      if (uniqueViolation(error) === POST_SLUG_INDEX)
        throw new ORPCError('CONFLICT', { message: 'Another post on this website has this slug' });

      throw error;
    });

  const [post] = inserted;

  // Another organisation's post has the id: row-level security hid it from the lookup.
  if (!post) throw new ORPCError('CONFLICT', { message: 'A post with this id exists already' });

  await saveTranslations(
    tx,
    { orgId: website.orgId, websiteId: website.id, objectType: 'post', objectId: post.id },
    translations ?? [],
    website.language,
  );

  return post;
};

/**
 * Writes a post from an old site as it stood: its id, dates, exact slug, views and author. Nothing
 * is announced: no event, job or notification, and its subscribers are not sent it.
 */
const importPost = writes(PERMISSIONS.import)
  .route({
    summary:
      'Imports a post from an old site with its id, dates, exact slug, views and author, sending nothing; importing it again returns the first copy',
  })
  .input(ImportedPost)
  .output(Post.extend({ created: z.boolean() }))
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId, { lock: true });
    const [same] = await tx.select(postColumns).from(posts).where(eq(posts.id, input.id));

    if (same) return { ...same, created: false };

    return { ...(await insertPost(tx, website, input)), created: true };
  });

export const postImportProcedures = { import: importPost };
