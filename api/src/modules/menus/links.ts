import { ORPCError } from '@orpc/server';
import { and, eq, inArray, or } from 'drizzle-orm';
import { z } from 'zod';
import type { Tx } from '#/db/client.ts';
import type { MenuLinkType } from '#/db/enums.ts';
import type { menuItems } from '#/db/schema/pages.ts';
import { pages } from '#/db/schema/pages.ts';
import { categories, posts, tags } from '#/db/schema/posts.ts';
import type { Website } from '../access.ts';
import { postPath } from '../posts/path.ts';
import { slugsIn } from '../slugs.ts';
import { live } from '../trash/live.ts';

type LinkTarget = Exclude<MenuLinkType, 'url'>;

const LINK_TARGETS: LinkTarget[] = ['page', 'post', 'category', 'tag'];

/** A page, post, category or tag an entry links to; the entry's `linkType` says which. */
export const Linked = z.object({ id: z.string(), title: z.string(), slug: z.string() });

type Target = z.infer<typeof Linked> & { number?: number };

/** What an entry can link to; a target in the Trash is as good as gone. */
const TARGETS = {
  page: { table: pages, title: pages.name, number: undefined },
  post: { table: posts, title: posts.title, number: posts.number },
  category: { table: categories, title: categories.name, number: undefined },
  tag: { table: tags, title: tags.name, number: undefined },
} as const;

const find = async (tx: Tx, linkType: LinkTarget, websiteId: string, keys: string[]) => {
  const { table, title, number } = TARGETS[linkType];

  const rows = await tx
    .select({ id: table.id, title, slug: table.slug, ...(number ? { number } : {}) })
    .from(table)
    .where(
      and(
        eq(table.websiteId, websiteId),
        live(table),
        or(inArray(table.id, keys), inArray(table.slug, keys)),
      ),
    );

  return rows satisfies Target[];
};

/**
 * The ids of what a menu entry links to, in order: one page, post or tag, or one or more
 * categories. Each can be named by id, slug, or an address such as `/category/news`.
 */
export const resolveTargets = async (
  tx: Tx,
  websiteId: string,
  linkType: LinkTarget,
  values: string[],
) => {
  if (!values.length) {
    throw new ORPCError('BAD_REQUEST', { message: `Choose the ${linkType} to link to` });
  }

  if (linkType !== 'category' && values.length > 1) {
    throw new ORPCError('BAD_REQUEST', { message: `An entry links to one ${linkType}` });
  }

  const keys = values.map((value) =>
    value
      .trim()
      .replaceAll(/^\/+|\/+$/gu, '')
      .replace(new RegExp(`^${linkType}/`, 'u'), ''),
  );

  const found = await find(tx, linkType, websiteId, keys);

  return keys.map((key) => {
    const target = found.find((row) => row.id === key || row.slug === key);

    if (!target) {
      throw new ORPCError('BAD_REQUEST', { message: `No such ${linkType} on this website` });
    }

    return target.id;
  });
};

/** The pattern with one target's `{id}` and `{slug}` filled in. */
const fill = (pattern: string, target: Target) =>
  pattern
    .replaceAll('{id}', encodeURIComponent(target.id))
    .replaceAll('{slug}', encodeURIComponent(target.slug));

/**
 * Categories' address from the website's `categoryUrl`: a query parameter holding `{id}` or
 * `{slug}` repeats for each category; the rest of the address takes the first.
 */
const categoryAddress = (pattern: string, [first, ...rest]: [Target, ...Target[]]) => {
  const [path = '', query] = pattern.split(/\?(.*)/su);

  const params = query
    ?.split('&')
    .flatMap((param) =>
      /\{(?:id|slug)\}/u.test(param)
        ? [first, ...rest].map((target) => fill(param, target))
        : [param],
    );

  return `${fill(path, first)}${params ? `?${params.join('&')}` : ''}`;
};

const addressOf = (
  website: Website,
  language: string,
  linkType: LinkTarget,
  [first, ...rest]: [Target, ...Target[]],
) => {
  switch (linkType) {
    case 'page':
      return `/${first.slug}`;
    case 'post':
      return postPath(website, first, language);
    case 'category':
      return categoryAddress(website.categoryUrl, [first, ...rest]);
    case 'tag':
      return `/tag/${first.slug}`;
  }
};

type MenuItem = Omit<typeof menuItems.$inferSelect, 'orgId' | 'retiredTargetId'>;

/**
 * Each entry with its address worked out from what it links to, and `linked` (id, title, slug of
 * each target) for the UI. Targets deleted or in the Trash drop out; with none left, the entry has
 * no address.
 */
const targetsOf = async (tx: Tx, website: Website, items: MenuItem[], language: string) => {
  // One query per kind of target, whatever the number of entries.
  const found = await Promise.all(
    LINK_TARGETS.map(async (linkType) => {
      const ids = items.flatMap((item) => (item.linkType === linkType ? item.targetIds : []));
      const rows = ids.length ? await find(tx, linkType, website.id, ids) : [];
      const slugs = await slugsIn(tx, linkType, rows, language, website.language);

      return [
        linkType,
        new Map(rows.map((row) => [row.id, { ...row, slug: slugs.get(row.id) ?? row.slug }])),
      ] as const;
    }),
  );

  const byType = new Map<LinkTarget, Map<string, Target>>(found);

  return <T extends MenuItem>(item: T) => {
    if (item.linkType === 'url') return { ...item, linked: [] };

    const known = byType.get(item.linkType);
    const [first, ...rest] = item.targetIds.flatMap((id) => known?.get(id) ?? []);

    if (!first) return { ...item, url: '', linked: [] };

    return {
      ...item,
      url: addressOf(website, language, item.linkType, [first, ...rest]),
      linked: [first, ...rest].map(({ id, title, slug }) => ({ id, title, slug })),
    };
  };
};

export const withLinks = async <T extends MenuItem>(
  tx: Tx,
  website: Website,
  items: T[],
  language = website.language,
) => items.map(await targetsOf(tx, website, items, language));

/** One entry with its address, as `withLinks` gives it. */
export const withLink = async <T extends MenuItem>(
  tx: Tx,
  website: Website,
  item: T,
  language = website.language,
) => (await targetsOf(tx, website, [item], language))(item);
