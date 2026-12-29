import { isDeepStrictEqual } from 'node:util';
import { and, desc, eq, notInArray } from 'drizzle-orm';
import type { Tx } from '#/db/client.ts';
import type { pages } from '#/db/schema/pages.ts';
import { postRevisions } from '#/db/schema/post-revisions.ts';
import type { PageItem } from '#/db/schema/shapes.ts';
import { translations } from '#/db/schema/translations.ts';

/** The versions kept per post or page and language; older ones go as new ones come. */
const KEPT_REVISIONS = 100;

/** What a version keeps: a page's name is its `title` and its description its `excerpt`. */
export const REVISION_FIELDS = [
  'title',
  'content',
  'excerpt',
  'seoTitle',
  'seoDescription',
  'pageItems',
] as const;

export type RevisionField = (typeof REVISION_FIELDS)[number];

export interface RevisionText extends Record<Exclude<RevisionField, 'pageItems'>, string> {
  /** A page's blocks; none for a post. */
  pageItems: PageItem[];
}

interface PostText extends Omit<RevisionText, 'pageItems'> {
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

    return { title, content, excerpt, seoTitle, seoDescription, pageItems: [], at: updatedAt };
  }

  const [row] = await tx
    .select({
      title: translations.title,
      content: translations.content,
      excerpt: translations.excerpt,
      seoTitle: translations.seoTitle,
      seoDescription: translations.seoDescription,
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
    seoTitle: row?.seoTitle ?? '',
    seoDescription: row?.seoDescription ?? '',
    pageItems: [],
    at: row?.updatedAt ?? post.updatedAt,
  };
};

/** The fields that differ between two versions. Blocks compare by what they hold, in any key order. */
export const changedBetween = (before: RevisionText, after: RevisionText): RevisionField[] =>
  REVISION_FIELDS.filter((field) =>
    field === 'pageItems'
      ? !isDeepStrictEqual(before.pageItems, after.pageItems)
      : before[field] !== after[field],
  );

const isEmpty = (text: RevisionText) => REVISION_FIELDS.every((field) => text[field].length === 0);

/** Whose version it is: one post's or one page's. */
type Owner = { postId: string } | { pageId: string };

export const ofOwner = (owner: Owner) =>
  'postId' in owner
    ? eq(postRevisions.postId, owner.postId)
    : eq(postRevisions.pageId, owner.pageId);

/**
 * Keeps the text after a save, when the save changed it. What was saved before the history began
 * first gets the text it had then, so its first change can be compared too. The oldest versions
 * past `KEPT_REVISIONS` go.
 */
const keep = async (
  tx: Tx,
  target: Owner & { orgId: string; websiteId: string; language: string },
  { before, after, userId }: { before: SavedText | null; after: RevisionText; userId: string },
) => {
  if (before && !changedBetween(before, after).length) return;

  const versions = and(ofOwner(target), eq(postRevisions.language, target.language));

  const [last] = await tx
    .select({ id: postRevisions.id })
    .from(postRevisions)
    .where(versions)
    .limit(1);

  if (!last && before && !isEmpty(before)) {
    const { at, ...text } = before;

    await tx.insert(postRevisions).values({ ...target, ...text, userId: null, createdAt: at });
  }

  await tx.insert(postRevisions).values({ ...target, ...after, userId });

  const kept = tx
    .select({ id: postRevisions.id })
    .from(postRevisions)
    .where(versions)
    .orderBy(desc(postRevisions.createdAt), desc(postRevisions.id))
    .limit(KEPT_REVISIONS);

  await tx.delete(postRevisions).where(and(versions, notInArray(postRevisions.id, kept)));
};

/** Keeps a post's text in `language` as a save left it. */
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

  await keep(
    tx,
    { orgId: website.orgId, websiteId: post.websiteId, postId: post.id, language },
    { before, after, userId },
  );
};

type PageText = Pick<
  typeof pages.$inferSelect,
  | 'id'
  | 'websiteId'
  | 'name'
  | 'description'
  | 'content'
  | 'seoTitle'
  | 'seoDescription'
  | 'pageItems'
  | 'updatedAt'
>;

const pageText = (page: PageText): RevisionText => ({
  title: page.name,
  content: page.content,
  excerpt: page.description,
  seoTitle: page.seoTitle,
  seoDescription: page.seoDescription,
  pageItems: page.pageItems,
});

/** Keeps a page's text and blocks, in the website's default language, as a save left them. */
export const recordPageRevision = (
  tx: Tx,
  {
    website,
    page,
    before,
    userId,
  }: {
    website: { orgId: string; language: string };
    page: PageText;
    /** The page before the save; null for one just made. */
    before: PageText | null;
    userId: string;
  },
) =>
  keep(
    tx,
    {
      orgId: website.orgId,
      websiteId: page.websiteId,
      pageId: page.id,
      language: website.language,
    },
    {
      before: before ? { ...pageText(before), at: before.updatedAt } : null,
      after: pageText(page),
      userId,
    },
  );
