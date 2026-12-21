import type { PluginMember } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { and, eq, inArray, isNull, or, type SQL, sql } from 'drizzle-orm';
import type { Tx } from '#/db/client.ts';
import { categoryAccess } from '#/db/schema/category-access.ts';
import { postTypeAccess } from '#/db/schema/post-type-access.ts';
import { categories, posts } from '#/db/schema/posts.ts';
import { isOwner, seesAllAuthors } from './access.ts';
import { live } from './trash/live.ts';

/** What a member is limited to on each website; a website missing from a map doesn't limit them. */
export interface PostScopes {
  /** Categories, with every subcategory below them. */
  categories: Map<string, Set<string>>;
  /** Post types, as `posts.type` holds them. */
  types: Map<string, Set<string>>;
}

const categoryScopes = async (tx: Tx, member: PluginMember, websiteIds?: string[]) => {
  const scopes: PostScopes['categories'] = new Map();

  const rows = await tx
    .select({ websiteId: categoryAccess.websiteId, categoryIds: categoryAccess.categoryIds })
    .from(categoryAccess)
    .where(
      and(
        eq(categoryAccess.userId, member.userId),
        websiteIds ? inArray(categoryAccess.websiteId, websiteIds) : undefined,
      ),
    );

  if (!rows.length) return scopes;

  const tree = await tx
    .select({ id: categories.id, parentId: categories.parentId, websiteId: categories.websiteId })
    .from(categories)
    .where(
      and(
        inArray(
          categories.websiteId,
          rows.map((row) => row.websiteId),
        ),
        live(categories),
      ),
    );

  for (const { websiteId, categoryIds } of rows) {
    const allowed = new Set(categoryIds);

    // Each pass takes in the children of what is in; it stops once a pass adds none.
    for (let grew = true; grew;) {
      grew = false;

      for (const category of tree) {
        if (
          category.websiteId === websiteId &&
          category.parentId &&
          allowed.has(category.parentId) &&
          !allowed.has(category.id)
        ) {
          allowed.add(category.id);
          grew = true;
        }
      }
    }

    scopes.set(websiteId, allowed);
  }

  return scopes;
};

const typeScopes = async (
  tx: Tx,
  member: PluginMember,
  websiteIds?: string[],
): Promise<PostScopes['types']> => {
  const rows = await tx
    .select({ websiteId: postTypeAccess.websiteId, typeIds: postTypeAccess.typeIds })
    .from(postTypeAccess)
    .where(
      and(
        eq(postTypeAccess.userId, member.userId),
        websiteIds ? inArray(postTypeAccess.websiteId, websiteIds) : undefined,
      ),
    );

  return new Map(rows.map((row) => [row.websiteId, new Set(row.typeIds)]));
};

/**
 * The member's limits on the websites given, or on every website without `websiteIds`. Owners
 * have none.
 */
export const postScopes = async (
  tx: Tx,
  member: PluginMember,
  websiteIds?: string[],
): Promise<PostScopes> => {
  if (isOwner(member)) return { categories: new Map(), types: new Map() };

  return {
    categories: await categoryScopes(tx, member, websiteIds),
    types: await typeScopes(tx, member, websiteIds),
  };
};

/** What deciding whether a member may see a post reads of it. */
type ScopedPost = Pick<
  typeof posts.$inferSelect,
  | 'websiteId'
  | 'type'
  | 'authorId'
  | 'categoryIds'
  | 'reviewRequestedAt'
  | 'reviewerId'
  | 'reviewRequestedBy'
>;

/**
 * A draft waiting for review that was sent to one editor, or that one took on, is theirs alone:
 * only they, its writer, whoever sent it and the owners see it, until the review ends.
 */
const notHeldFrom = (userId: string) =>
  or(
    isNull(posts.reviewRequestedAt),
    isNull(posts.reviewerId),
    eq(posts.reviewerId, userId),
    eq(posts.reviewRequestedBy, userId),
    eq(posts.authorId, userId),
  );

/** Whether the post is held for another editor's review, out of the member's sight. */
const heldFrom = (post: ScopedPost, member: PluginMember) =>
  !isOwner(member) &&
  post.reviewRequestedAt !== null &&
  post.reviewerId !== null &&
  ![post.reviewerId, post.reviewRequestedBy, post.authorId].includes(member.userId);

/** Only posts of the member's types, on the websites that limit them to some. */
export const ofTypes = ({ types }: Pick<PostScopes, 'types'>): SQL | undefined =>
  and(
    ...[...types].map(([websiteId, allowed]) =>
      or(
        sql`${posts.websiteId} <> ${websiteId}`,
        sql`${posts.type} = any(${sql.param([...allowed])}::text[])`,
      ),
    ),
  );

/**
 * The posts the member may see: everyone's with `all_authors`, else their own; and on a website
 * that limits them, only posts of their types, and only their own or those in one of their
 * categories. Never a draft held for another editor's review, except to an owner, who may take it back from an editor who is away.
 */
export const visiblePosts = (
  member: PluginMember,
  scopes: PostScopes,
  /** Everyone's posts whatever the member's own right, as reports count them. */
  { everyone = false } = {},
): SQL | undefined =>
  and(
    isOwner(member) ? undefined : notHeldFrom(member.userId),
    everyone || seesAllAuthors(member) ? undefined : eq(posts.authorId, member.userId),
    ofTypes(scopes),
    ...[...scopes.categories].map(([websiteId, allowed]) =>
      or(
        sql`${posts.websiteId} <> ${websiteId}`,
        eq(posts.authorId, member.userId),
        sql`${posts.categoryIds} && ${sql.param([...allowed])}::text[]`,
      ),
    ),
  );

/** `visiblePosts` on one website. */
export const visibleOn = async (tx: Tx, member: PluginMember, websiteId: string) =>
  visiblePosts(member, await postScopes(tx, member, [websiteId]));

/** The member's categories on a website, or null when it doesn't limit them. */
export const allowedCategories = async (tx: Tx, member: PluginMember, websiteId: string) =>
  (await postScopes(tx, member, [websiteId])).categories.get(websiteId) ?? null;

/** The member's post types on a website, or null when it doesn't limit them. */
export const allowedTypes = async (tx: Tx, member: PluginMember, websiteId: string) =>
  (await postScopes(tx, member, [websiteId])).types.get(websiteId) ?? null;

/** Throws FORBIDDEN when the website limits the member to other post types than this one. */
export const requireType = (
  { types }: Pick<PostScopes, 'types'>,
  { websiteId, type }: Pick<ScopedPost, 'websiteId' | 'type'>,
) => {
  if (types.get(websiteId)?.has(type) === false) {
    throw new ORPCError('FORBIDDEN', { message: 'You can only use your own post types' });
  }
};

/**
 * Throws FORBIDDEN unless the member may work on the post; NOT_FOUND for a draft held for another
 * editor's review, which the member must not know of.
 */
export const requirePostAccess = (member: PluginMember, scopes: PostScopes, post: ScopedPost) => {
  if (heldFrom(post, member)) {
    throw new ORPCError('NOT_FOUND', { message: 'No such post' });
  }

  requireType(scopes, post);

  const mine = post.authorId === member.userId;

  if (!seesAllAuthors(member) && !mine) {
    throw new ORPCError('FORBIDDEN', { message: 'You can only work on your own posts' });
  }

  const allowed = scopes.categories.get(post.websiteId);

  if (allowed && !mine && !post.categoryIds.some((id) => allowed.has(id))) {
    throw new ORPCError('FORBIDDEN', { message: 'This post is outside your categories' });
  }
};

/**
 * The categories a post saved by a limited member ends up in. They may add only their own; the
 * ones already on it outside theirs stay, as the member can't see them to keep them. The post
 * must be in at least one of theirs, so the editors of that category see it. A save that leaves
 * the categories as they are (`next` undefined) keeps them.
 */
export const scopedCategories = (
  allowed: Set<string> | null,
  next: string[] | undefined,
  before: string[],
): string[] | undefined => {
  if (!allowed || !next) return next;

  if (next.some((id) => !before.includes(id) && !allowed.has(id))) {
    throw new ORPCError('FORBIDDEN', { message: 'You can only use your own categories' });
  }

  const result = [...new Set([...next, ...before.filter((id) => !allowed.has(id))])];

  if (!result.some((id) => allowed.has(id))) {
    throw new ORPCError('BAD_REQUEST', { message: 'Put the post in one of your categories' });
  }

  return result;
};
