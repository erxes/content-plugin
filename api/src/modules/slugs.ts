import { escapeLike } from '@erxes/plugin-sdk/filter';
import { and, eq, like, ne, or, type SQL } from 'drizzle-orm';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';
import type { Tx } from '#/db/client.ts';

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

type Sluggable = PgTable & { id: PgColumn; websiteId: PgColumn; slug: PgColumn };

/**
 * `base`, or `base_2`, `base_3`… : the first one no other row of the website
 * uses. Call it with the website row locked (`openWebsite(..., { lock: true })`),
 * so two writes can't pick the same one.
 */
export const freeSlug = async (
  tx: Tx,
  target: Sluggable,
  websiteId: string,
  base: string,
  exceptId?: string,
) => {
  const conditions: (SQL | undefined)[] = [
    eq(target.websiteId, websiteId),
    or(eq(target.slug, base), like(target.slug, `${escapeLike(base)}\\_%`)),
    exceptId ? ne(target.id, exceptId) : undefined,
  ];

  const rows = await tx
    .select({ slug: target.slug })
    .from(target)
    .where(and(...conditions));

  const taken = new Set(rows.map((row) => String(row.slug)));

  if (!taken.has(base)) return base;

  let count = 2;

  while (taken.has(`${base}_${count}`)) count += 1;

  return `${base}_${count}`;
};
