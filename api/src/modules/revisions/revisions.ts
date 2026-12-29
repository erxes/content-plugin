import { ORPCError } from '@orpc/server';
import type { PluginMember } from '@erxes/plugin-sdk';
import { and, desc, eq, lt, or } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { postRevisions } from '#/db/schema/post-revisions.ts';
import { PageItem } from '#/db/schema/shapes.ts';
import { reads } from '#/orpc.ts';
import { Id, Language } from '../inputs.ts';
import { openWebsite } from '../access.ts';
import { openPost } from '../posts/open.ts';
import { openPage } from '../pages/pages.ts';
import { changedBetween, ofOwner, REVISION_FIELDS } from './record.ts';

const Field = z.enum(REVISION_FIELDS);

const Text = z.object({
  title: z.string(),
  content: z.string(),
  excerpt: z.string(),
  seoTitle: z.string(),
  seoDescription: z.string(),
  /** A page's blocks; empty for a post. */
  pageItems: z.array(PageItem),
});

const RevisionSummary = z.object({
  id: z.string(),
  language: z.string(),
  /** The member who saved it; null for the text it had before its history began. */
  userId: z.string().nullable(),
  createdAt: z.date(),
  /** What it changed from the version before it; empty for the first one. */
  changed: z.array(Field),
});

/** The website of the post or page whose versions the member asks for, which they must be able to open. */
const websiteOf = async (
  tx: Tx,
  member: PluginMember,
  owner: { postId?: string | null; pageId?: string | null },
) => {
  if (owner.postId) return (await openPost(tx, member, owner.postId)).website;

  if (!owner.pageId) throw new ORPCError('BAD_REQUEST', { message: 'Name a post or a page' });

  return openWebsite(tx, member, (await openPage(tx, owner.pageId)).websiteId);
};

/** A post's or page's versions in a language (the default without one), newest first. */
const list = reads(PERMISSIONS.view)
  .route({
    summary:
      "Lists a post's or page's saved versions in a language, newest first: who saved each, when, and what it changed (a page's name is its title, its description its excerpt)",
  })
  .input(
    z.union([
      z.object({ postId: Id, language: Language.optional() }),
      z.object({ pageId: Id, language: Language.optional() }),
    ]),
  )
  .output(z.array(RevisionSummary))
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await websiteOf(tx, member, input);

    const rows = await tx
      .select()
      .from(postRevisions)
      .where(and(ofOwner(input), eq(postRevisions.language, input.language ?? website.language)))
      .orderBy(desc(postRevisions.createdAt), desc(postRevisions.id));

    return rows.map((row, index) => {
      const before = rows[index + 1];

      return {
        id: row.id,
        language: row.language,
        userId: row.userId,
        createdAt: row.createdAt,
        changed: before ? changedBetween(before, row) : [],
      };
    });
  });

/** One version's text, and the text of the version before it to compare with. */
const get = reads(PERMISSIONS.view)
  .route({
    summary:
      'Gets one version of a post or page: its title, content, excerpt, SEO text and blocks, and the version before it to compare with (null for the first)',
  })
  .input(z.object({ id: Id }))
  .output(
    z.object({
      revision: RevisionSummary.omit({ changed: true }).extend(Text.shape),
      previous: Text.nullable(),
    }),
  )
  .handler(async ({ input, context: { tx, member } }) => {
    const [revision] = await tx.select().from(postRevisions).where(eq(postRevisions.id, input.id));

    if (!revision) throw new ORPCError('NOT_FOUND', { message: 'No such version' });

    await websiteOf(tx, member, revision);

    const [previous] = await tx
      .select()
      .from(postRevisions)
      .where(
        and(
          revision.postId
            ? eq(postRevisions.postId, revision.postId)
            : eq(postRevisions.pageId, revision.pageId ?? ''),
          eq(postRevisions.language, revision.language),
          or(
            lt(postRevisions.createdAt, revision.createdAt),
            and(eq(postRevisions.createdAt, revision.createdAt), lt(postRevisions.id, revision.id)),
          ),
        ),
      )
      .orderBy(desc(postRevisions.createdAt), desc(postRevisions.id))
      .limit(1);

    return { revision, previous: previous ?? null };
  });

export const revisionProcedures = { list, get };
