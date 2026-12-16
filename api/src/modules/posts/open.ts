import type { PluginMember } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { and, eq, inArray } from 'drizzle-orm';
import type { Tx } from '#/db/client.ts';
import { posts } from '#/db/schema/posts.ts';
import { openWebsite } from '../access.ts';
import { categoryScopes, requirePostAccess } from '../category-access/scope.ts';
import { inTrash, notTrashed, postColumns } from './query.ts';

/** `trashed`: the post must be in the Trash, as restoring and deleting forever need; else in use. */
interface Open {
  lock?: boolean;
  trashed?: boolean;
}

/** A post in use the member may work on, with its website; a trashed one only with `trashed`. */
export const openPost = async (
  tx: Tx,
  member: PluginMember,
  id: string,
  { lock = false, trashed = false }: Open = {},
) => {
  const [post] = await tx
    .select(postColumns)
    .from(posts)
    .where(and(eq(posts.id, id), trashed ? inTrash : notTrashed));

  if (!post) throw new ORPCError('NOT_FOUND', { message: 'No such post' });

  const website = await openWebsite(tx, member, post.websiteId, { lock });
  const scopes = await categoryScopes(tx, member, [post.websiteId]);

  requirePostAccess(member, scopes, post);

  /** The member's categories on the website, or null when it doesn't limit them. */
  const allowed = scopes.get(post.websiteId) ?? null;

  return { post, website, allowed };
};

/**
 * Opens each of the posts the member may change, or refuses them all; with their websites and the
 * member's category limits on them. In use, or in the Trash with `trashed`.
 */
export const openAll = async (
  tx: Tx,
  member: PluginMember,
  input: string[],
  { trashed = false }: Pick<Open, 'trashed'> = {},
) => {
  const ids = [...new Set(input)];

  // Locked, so two changes to the same posts at once apply one after the other.
  const found = await tx
    .select(postColumns)
    .from(posts)
    .where(and(inArray(posts.id, ids), trashed ? inTrash : notTrashed))
    .for('update');

  if (found.length !== ids.length) throw new ORPCError('NOT_FOUND', { message: 'No such post' });

  const websiteIds = [...new Set(found.map((post) => post.websiteId))];

  const websites = await Promise.all(
    websiteIds.map((websiteId) => openWebsite(tx, member, websiteId)),
  );

  const scopes = await categoryScopes(tx, member, websiteIds);

  for (const post of found) requirePostAccess(member, scopes, post);

  return { found, ids: found.map((post) => post.id), websites, scopes };
};
