import type { PluginMember } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import type { PostStatus } from '#/db/enums.ts';
import { seesAllAuthors } from '../access.ts';

const LIVE: ReadonlySet<PostStatus> = new Set(['published', 'scheduled']);

interface Byline {
  status: PostStatus;
  authorId: string | null;
  /** An imported post's author on the old site, when they are not a member here. */
  authorName: string | null;
}

/**
 * Crediting a post to another member is an editor's choice: only a member who works on everyone's
 * posts picks someone other than `current`.
 */
export const requireAuthorChoice = (
  member: PluginMember,
  authorId: string | undefined,
  current: string | null,
) => {
  if (authorId && authorId !== current && !seesAllAuthors(member)) {
    throw new ORPCError('FORBIDDEN', {
      message: "Only members who work on everyone's posts choose the author",
    });
  }
};

/**
 * A post goes live, published or scheduled, only with an author: a member, a customer or an old
 * site's byline. A post already live stays as it is, so the old archive keeps working.
 */
export const requireAuthorToGoLive = (before: PostStatus | null, after: Byline) => {
  if (!LIVE.has(after.status) || (before && LIVE.has(before))) return;

  if (!after.authorId && !after.authorName) {
    throw new ORPCError('BAD_REQUEST', { message: 'Choose an author first' });
  }
};

/** The columns that credit a post to the member `authorId`; nothing when none was picked. */
export const creditTo = (authorId: string | undefined) =>
  authorId ? { authorKind: 'member' as const, authorId, authorName: null } : {};
