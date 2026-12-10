import { ORPCError } from '@orpc/server';
import { and, desc, eq, lt, or } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { postRevisions } from '#/db/schema/post-revisions.ts';
import { reads } from '#/orpc.ts';
import { Id, Language } from '../inputs.ts';
import { openPost } from '../posts/posts.ts';
import { REVISION_FIELDS, type RevisionText } from './record.ts';

const Field = z.enum(REVISION_FIELDS);

const Text = z.object({
  title: z.string(),
  content: z.string(),
  excerpt: z.string(),
  seoTitle: z.string(),
  seoDescription: z.string(),
});

const RevisionSummary = z.object({
  id: z.string(),
  language: z.string(),
  /** The member who saved it; null for the text the post had before its history began. */
  userId: z.string().nullable(),
  createdAt: z.date(),
  /** What it changed from the version before it; empty for the first one. */
  changed: z.array(Field),
});

const changedFrom = (before: RevisionText | undefined, after: RevisionText) =>
  before ? REVISION_FIELDS.filter((field) => before[field] !== after[field]) : [];

/** A post's versions in a language (the default without one), newest first. */
const list = reads(PERMISSIONS.view)
  .route({
    summary:
      "Lists a post's saved versions in a language, newest first: who saved each, when, and which of title, content, excerpt, SEO title and SEO description it changed",
  })
  .input(z.object({ postId: Id, language: Language.optional() }))
  .output(z.array(RevisionSummary))
  .handler(async ({ input, context: { tx, member } }) => {
    const { post, website } = await openPost(tx, member, input.postId);

    const rows = await tx
      .select()
      .from(postRevisions)
      .where(
        and(
          eq(postRevisions.postId, post.id),
          eq(postRevisions.language, input.language ?? website.language),
        ),
      )
      .orderBy(desc(postRevisions.createdAt), desc(postRevisions.id));

    return rows.map((row, index) => ({
      id: row.id,
      language: row.language,
      userId: row.userId,
      createdAt: row.createdAt,
      changed: changedFrom(rows[index + 1], row),
    }));
  });

/** One version's text, and the text of the version before it to compare with. */
const get = reads(PERMISSIONS.view)
  .route({
    summary:
      'Gets one version of a post: its title, content, excerpt and SEO text, and the version before it to compare with (null for the first)',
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

    await openPost(tx, member, revision.postId);

    const [previous] = await tx
      .select()
      .from(postRevisions)
      .where(
        and(
          eq(postRevisions.postId, revision.postId),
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
