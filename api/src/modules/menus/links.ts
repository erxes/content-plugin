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
import { notTrashed } from '../posts/query.ts';

type LinkTarget = Exclude<MenuLinkType, 'url'>;

const LINK_TARGETS: LinkTarget[] = ['page', 'post', 'category', 'tag'];

/** The page, post, category or tag an entry links to; the entry's `linkType` says which. */
export const Linked = z.object({ id: z.string(), title: z.string(), slug: z.string() });

type Target = z.infer<typeof Linked> & { number?: number };

/** What an entry can link to; a post in the Trash is as good as gone. */
const TARGETS = {
  page: { table: pages, title: pages.name, number: undefined, inUse: undefined },
  post: { table: posts, title: posts.title, number: posts.number, inUse: notTrashed },
  category: { table: categories, title: categories.name, number: undefined, inUse: undefined },
  tag: { table: tags, title: tags.name, number: undefined, inUse: undefined },
} as const;

const find = async (tx: Tx, linkType: LinkTarget, websiteId: string, keys: string[]) => {
  const { table, title, number, inUse } = TARGETS[linkType];

  const rows = await tx
    .select({ id: table.id, title, slug: table.slug, ...(number ? { number } : {}) })
    .from(table)
    .where(
      and(
        eq(table.websiteId, websiteId),
        inUse,
        or(inArray(table.id, keys), inArray(table.slug, keys)),
      ),
    );

  return rows satisfies Target[];
};

/**
 * The id of the page, post, category or tag a menu entry links to. It can be
 * named by id, slug, or an address such as `/category/news`.
 */
export const resolveTarget = async (
  tx: Tx,
  websiteId: string,
  linkType: LinkTarget,
  value: string,
) => {
  const key = value
    .trim()
    .replaceAll(/^\/+|\/+$/gu, '')
    .replace(new RegExp(`^${linkType}/`, 'u'), '');

  const [found] = await find(tx, linkType, websiteId, [key]);

  if (!found)
    throw new ORPCError('BAD_REQUEST', { message: `No such ${linkType} on this website` });

  return found.id;
};

const addressOf = (website: Website, linkType: LinkTarget, target: Target) => {
  switch (linkType) {
    case 'page':
      return `/${target.slug}`;
    case 'post':
      return postPath(website, target);
    case 'category':
      return `/category/${target.slug}`;
    case 'tag':
      return `/tag/${target.slug}`;
  }
};

type MenuItem = Omit<typeof menuItems.$inferSelect, 'orgId'>;

/**
 * Each entry with its address worked out from what it links to, and
 * `linked` (id, title, slug) for the UI. A link whose target was deleted has
 * no address and `linked: null`.
 */
const targetsOf = async (tx: Tx, website: Website, items: MenuItem[]) => {
  // One query per kind of target, whatever the number of entries.
  const found = await Promise.all(
    LINK_TARGETS.map(async (linkType) => {
      const ids = items
        .filter((item) => item.linkType === linkType && item.targetId)
        .map((item) => item.targetId ?? '');

      const rows = ids.length ? await find(tx, linkType, website.id, ids) : [];

      return [linkType, new Map(rows.map((row) => [row.id, row]))] as const;
    }),
  );

  const byType = new Map<LinkTarget, Map<string, Target>>(found);

  return <T extends MenuItem>(item: T) => {
    if (item.linkType === 'url') return { ...item, linked: null };

    const target = item.targetId ? byType.get(item.linkType)?.get(item.targetId) : undefined;

    return target
      ? {
          ...item,
          url: addressOf(website, item.linkType, target),
          linked: { id: target.id, title: target.title, slug: target.slug },
        }
      : { ...item, url: '', linked: null };
  };
};

export const withLinks = async <T extends MenuItem>(tx: Tx, website: Website, items: T[]) =>
  items.map(await targetsOf(tx, website, items));

/** One entry with its address, as `withLinks` gives it. */
export const withLink = async <T extends MenuItem>(tx: Tx, website: Website, item: T) =>
  (await targetsOf(tx, website, [item]))(item);
