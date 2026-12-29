import { escapeLike } from '@erxes/plugin-sdk/filter';
import { and, eq, inArray, like, ne, or } from 'drizzle-orm';
import { unionAll } from 'drizzle-orm/pg-core';
import type { Tx } from '#/db/client.ts';
import type { Addressed } from '#/db/enums.ts';
import { formerSlugs } from '#/db/schema/addresses.ts';
import { pages } from '#/db/schema/pages.ts';
import { categories, posts, tags } from '#/db/schema/posts.ts';
import { translations } from '#/db/schema/translations.ts';

const CYRILLIC_TO_LATIN: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'yo',
  ж: 'j',
  з: 'z',
  и: 'i',
  й: 'i',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  ө: 'u',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ү: 'u',
  ф: 'f',
  х: 'kh',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'shch',
  ъ: '',
  ы: 'y',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
};

const MAX_LENGTH = 60;
const FALLBACK = 'untitled';

/**
 * A URL-safe slug from a name or title: Mongolian Cyrillic is transliterated,
 * accents dropped, at most 60 characters, cut at a word. The UI's preview
 * (ui/src/shared/slug.ts) does the same.
 */
export const createSlug = (title: string) => {
  const slug = Array.from(title.toLowerCase())
    .map((char) => CYRILLIC_TO_LATIN[char] ?? char)
    .join('')
    .normalize('NFKD')
    .replaceAll(/[̀-ͯ]/gu, '')
    .replaceAll(/[^a-z0-9\s-]/gu, '')
    .trim()
    .replaceAll(/\s+/gu, '-')
    .split('-')
    .filter(Boolean)
    .join('-');

  if (!slug) return FALLBACK;

  if (slug.length <= MAX_LENGTH) return slug;

  const cut = slug.slice(0, MAX_LENGTH);
  const lastDash = cut.lastIndexOf('-');

  return (lastDash > 0 ? cut.slice(0, lastDash) : cut).replace(/-+$/u, '') || FALLBACK;
};

/** What has a slug, each unique per website. */
const TABLES = { post: posts, category: categories, tag: tags, page: pages } satisfies Record<
  Addressed,
  unknown
>;

/**
 * `base`, or `base_2`, `base_3`… : the first one that opens no other object of this kind on the
 * website, in any language, so an address never opens two. Call it with the website row locked
 * (`openWebsite(..., { lock: true })`), so two writes can't pick the same one.
 */
export const freeSlug = async (
  tx: Tx,
  objectType: Addressed,
  websiteId: string,
  base: string,
  exceptId?: string,
) => {
  const target = TABLES[objectType];
  const numbered = `${escapeLike(base)}\\_%`;

  const rows = await unionAll(
    tx
      .select({ slug: target.slug })
      .from(target)
      .where(
        and(
          eq(target.websiteId, websiteId),
          or(eq(target.slug, base), like(target.slug, numbered)),
          exceptId ? ne(target.id, exceptId) : undefined,
        ),
      ),
    tx
      .select({ slug: translations.slug })
      .from(translations)
      .where(
        and(
          eq(translations.websiteId, websiteId),
          eq(translations.objectType, objectType),
          or(eq(translations.slug, base), like(translations.slug, numbered)),
          exceptId ? ne(translations.objectId, exceptId) : undefined,
        ),
      ),
  );

  const taken = new Set(rows.map((row) => row.slug));

  if (!taken.has(base)) return base;

  let count = 2;

  while (taken.has(`${base}_${count}`)) count += 1;

  return `${base}_${count}`;
};

interface Owner {
  orgId: string;
  websiteId: string;
  objectType: Addressed;
  objectId: string;
}

/**
 * Remembers the slug an object left, so its old address still finds it. Give it only what the
 * website showed: nobody has a link to a draft.
 */
export const keepFormerSlug = async (tx: Tx, owner: Owner, before: string, after: string) => {
  if (!before || before === after) return;

  await tx
    .insert(formerSlugs)
    .values({ ...owner, slug: before })
    .onConflictDoUpdate({
      target: [formerSlugs.orgId, formerSlugs.websiteId, formerSlugs.objectType, formerSlugs.slug],
      set: { objectId: owner.objectId, createdAt: new Date() },
    });
};

/**
 * The slug a language's text takes: free across the website, or empty when it is the object's own
 * slug anyway. A slug it leaves is kept as a former one.
 */
export const translatedSlug = async (
  tx: Tx,
  owner: Owner & { language: string },
  asked: string,
): Promise<string> => {
  const { language, ...object } = owner;
  const target = TABLES[owner.objectType];

  const [own] = await tx
    .select({ slug: target.slug })
    .from(target)
    .where(eq(target.id, owner.objectId));

  const wanted = asked ? createSlug(asked) : '';

  const slug =
    !wanted || wanted === own?.slug
      ? ''
      : await freeSlug(tx, owner.objectType, owner.websiteId, wanted, owner.objectId);

  const [current] = await tx
    .select({ slug: translations.slug })
    .from(translations)
    .where(
      and(
        eq(translations.objectType, owner.objectType),
        eq(translations.objectId, owner.objectId),
        eq(translations.language, language),
      ),
    );

  await keepFormerSlug(tx, object, current?.slug ?? '', slug);

  return slug;
};

/**
 * The object an address opens: by its slug, by its slug in another language, or by one it had
 * before. The caller reads the object, and so decides whether the website shows it.
 */
export const objectAt = async (
  tx: Tx,
  objectType: Addressed,
  websiteId: string,
  slug: string,
): Promise<string | undefined> => {
  const target = TABLES[objectType];

  const [own] = await tx
    .select({ id: target.id })
    .from(target)
    .where(and(eq(target.websiteId, websiteId), eq(target.slug, slug)));

  if (own) return own.id;

  const [translated] = await tx
    .select({ id: translations.objectId })
    .from(translations)
    .where(
      and(
        eq(translations.websiteId, websiteId),
        eq(translations.objectType, objectType),
        eq(translations.slug, slug),
        ne(translations.slug, ''),
      ),
    );

  if (translated) return translated.id;

  const [former] = await tx
    .select({ id: formerSlugs.objectId })
    .from(formerSlugs)
    .where(
      and(
        eq(formerSlugs.websiteId, websiteId),
        eq(formerSlugs.objectType, objectType),
        eq(formerSlugs.slug, slug),
      ),
    );

  return former?.id;
};

/** The slugs of those rows that have one of their own in `language`, by id. */
export const slugsIn = async (
  tx: Tx,
  objectType: Addressed,
  rows: { id: string }[],
  language: string,
  defaultLanguage: string,
) => {
  if (language === defaultLanguage || !rows.length) return new Map<string, string>();

  const found = await tx
    .select({ id: translations.objectId, slug: translations.slug })
    .from(translations)
    .where(
      and(
        eq(translations.objectType, objectType),
        eq(translations.language, language),
        ne(translations.slug, ''),
        inArray(
          translations.objectId,
          rows.map((row) => row.id),
        ),
      ),
    );

  return new Map(found.map((row) => [row.id, row.slug]));
};

/** Forgets the old addresses of objects deleted forever. */
export const removeFormerSlugs = (tx: Tx, objectType: Addressed, objectIds: string[]) =>
  tx
    .delete(formerSlugs)
    .where(and(eq(formerSlugs.objectType, objectType), inArray(formerSlugs.objectId, objectIds)));
