import { and, eq, isNotNull } from 'drizzle-orm';
import { core } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { posts } from '#/db/schema/posts.ts';
import { logger } from '#/logger.ts';
import { coreFileMention } from './file-urls.ts';

/** What a website shows of a member who wrote a post: their profile's name and photo, never how to reach them. */
interface Byline {
  name: string | null;
  avatarUrl: string | null;
}

const REUSE_MS = 10 * 60_000;

/** Core answers at most this many ids at once. */
const PAGE = 100;

const known = new Map<string, { byline: Byline | null; until: number }>();

const keyOf = (orgId: string, id: string) => `${orgId}/${id}`;

const fetchBylines = async (orgId: string, ids: string[]) => {
  const batches = Array.from({ length: Math.ceil(ids.length / PAGE) }, (_, index) =>
    ids.slice(index * PAGE, (index + 1) * PAGE),
  );

  const pages = await Promise.all(
    batches.map((batch) =>
      core.forOrg(orgId).users.list({ ids: batch.join(','), limit: batch.length }),
    ),
  );

  return new Map<string, Byline>(
    pages.flatMap((page) =>
      page.data.map((user) => [
        user.id,
        { name: user.fullName || null, avatarUrl: user.avatarUrl },
      ]),
    ),
  );
};

/**
 * The bylines of the members `ids`, from core, kept for 10 minutes. A member core no longer has
 * gets none. When core does not answer, the posts still show, without names.
 */
export const memberBylines = async (orgId: string, ids: string[]) => {
  const now = Date.now();

  const missing = [...new Set(ids)].filter(
    (id) => (known.get(keyOf(orgId, id))?.until ?? 0) <= now,
  );

  if (missing.length) {
    try {
      const found = await fetchBylines(orgId, missing);

      for (const id of missing) {
        known.set(keyOf(orgId, id), { byline: found.get(id) ?? null, until: now + REUSE_MS });
      }
    } catch (error) {
      logger.warn(
        { err: error, orgId, members: missing.length },
        'post authors not read from core',
      );
    }
  }

  return new Map(
    ids.flatMap((id) => {
      const byline = known.get(keyOf(orgId, id))?.byline;

      return byline ? [[id, byline] as const] : [];
    }),
  );
};

/** Whether `fileId` is the photo of a member who wrote a published post, so websites may show it. */
export const isAuthorPhoto = async (orgId: string, fileId: string) => {
  const authors = await withOrg(orgId, (tx) =>
    tx
      .selectDistinct({ id: posts.authorId })
      .from(posts)
      .where(
        and(
          eq(posts.status, 'published'),
          eq(posts.authorKind, 'member'),
          isNotNull(posts.authorId),
        ),
      ),
  );

  const bylines = await memberBylines(
    orgId,
    authors.flatMap((row) => (row.id ? [row.id] : [])),
  );

  const mention = coreFileMention(fileId);

  return [...bylines.values()].some((byline) => byline.avatarUrl?.endsWith(mention));
};
