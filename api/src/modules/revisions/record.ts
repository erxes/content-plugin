import { and, desc, eq, notInArray } from 'drizzle-orm';
import type { Tx } from '#/db/client.ts';
import { postRevisions } from '#/db/schema/post-revisions.ts';
import { translations } from '#/db/schema/translations.ts';

/** The versions kept per post and language; older ones go as new ones come. */
const KEPT_REVISIONS = 100;

/** The text a version keeps. */
export const REVISION_FIELDS = [
  'title',
  'content',
  'excerpt',
  'seoTitle',
  'seoDescription',
] as const;

export type RevisionText = Record<(typeof REVISION_FIELDS)[number], string>;

interface PostText extends RevisionText {
  id: string;
  websiteId: string;
  updatedAt: Date;
}

/** Text as it stood, and when it was last saved. */
interface SavedText extends RevisionText {
  at: Date;
}

/** A post's text in `language`: its own in the default language, else the translation's. */
export const textIn = async (
  tx: Tx,
  post: PostText,
  language: string,
  defaultLanguage: string,
): Promise<SavedText> => {
  if (language === defaultLanguage) {
    const { title, content, excerpt, seoTitle, seoDescription, updatedAt } = post;

    return { title, content, excerpt, seoTitle, seoDescription, at: updatedAt };
  }

  const [row] = await tx
    .select({
      title: translations.title,
      content: translations.content,
      excerpt: translations.excerpt,
      updatedAt: translations.updatedAt,
    })
    .from(translations)
    .where(
      and(
        eq(translations.objectType, 'post'),
        eq(translations.objectId, post.id),
        eq(translations.language, language),
      ),
    );

  return {
    title: row?.title ?? '',
    content: row?.content ?? '',
    excerpt: row?.excerpt ?? '',
    seoTitle: '',
    seoDescription: '',
    at: row?.updatedAt ?? post.updatedAt,
  };
};

const same = (a: RevisionText, b: RevisionText) =>
  REVISION_FIELDS.every((field) => a[field] === b[field]);

const isEmpty = (text: RevisionText) => REVISION_FIELDS.every((field) => !text[field]);

/**
 * Keeps the post's text in `language` after a save, when it changed. A post saved before its
 * history began first gets the text it had then, so its first change can be compared too. The
 * oldest versions past `KEPT_REVISIONS` go.
 */
export const recordRevision = async (
  tx: Tx,
  {
    website,
    post,
    language,
    before,
    userId,
  }: {
    website: { orgId: string; language: string };
    /** The post as the save left it. */
    post: PostText;
    language: string;
    /** The text before the save, from `textIn`; null for a post just written. */
    before: SavedText | null;
    userId: string;
  },
) => {
  const { at: _savedNow, ...after } = await textIn(tx, post, language, website.language);

  if (before && same(before, after)) return;

  const ofPost = and(eq(postRevisions.postId, post.id), eq(postRevisions.language, language));

  const [last] = await tx
    .select({ id: postRevisions.id })
    .from(postRevisions)
    .where(ofPost)
    .limit(1);

  const target = { orgId: website.orgId, websiteId: post.websiteId, postId: post.id, language };

  if (!last && before && !isEmpty(before)) {
    const { at, ...text } = before;

    await tx.insert(postRevisions).values({ ...target, ...text, userId: null, createdAt: at });
  }

  await tx.insert(postRevisions).values({ ...target, ...after, userId });

  const kept = tx
    .select({ id: postRevisions.id })
    .from(postRevisions)
    .where(ofPost)
    .orderBy(desc(postRevisions.createdAt), desc(postRevisions.id))
    .limit(KEPT_REVISIONS);

  await tx.delete(postRevisions).where(and(ofPost, notInArray(postRevisions.id, kept)));
};
