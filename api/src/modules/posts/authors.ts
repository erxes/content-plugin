import type { PluginMember } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { seesAllAuthors } from '../access.ts';

/**
 * Crediting a post to another member, or to no one, is an editor's choice: only a member who works
 * on everyone's posts picks other than `current`.
 */
export const requireAuthorChoice = (
  member: PluginMember,
  authorId: string | null | undefined,
  current: string | null,
) => {
  if (authorId !== undefined && authorId !== current && !seesAllAuthors(member)) {
    throw new ORPCError('FORBIDDEN', {
      message: "Only members who work on everyone's posts choose the author",
    });
  }
};

/**
 * The columns that credit a post to the member `authorId`, or to no one for null, which also drops
 * an old site's byline; nothing when the author stays.
 */
export const creditTo = (authorId: string | null | undefined) =>
  authorId === undefined ? {} : { authorKind: 'member' as const, authorId, authorName: null };
