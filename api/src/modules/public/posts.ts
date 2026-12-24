import { ORPCError } from '@orpc/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { POST_URL_FIELDS, REACTIONS } from '#/db/enums.ts';
import { categories, posts } from '#/db/schema/posts.ts';
import type { Tx } from '#/db/client.ts';
import type { Website } from '../access.ts';
import { Language } from '../inputs.ts';
import { Translated } from '../outputs.ts';
import {
  findPosts,
  findPostSummaries,
  notTrashed,
  Post,
  PostFilter,
  postColumns,
  typeIdOf,
} from '../posts/query.ts';
import { publishPostCreated } from '../posts/activity.ts';
import { createdEvents, recordPostEvents } from '../posts/events.ts';
import { createPost, PostFields } from '../posts/service.ts';
import {
  countView,
  mostViewed,
  MostViewedInput,
  mostViewedSummaries,
  react,
} from '../posts/views.ts';
import { inLanguage, inLanguageOne, summariesInLanguage } from '../translations/fields.ts';
import { presentPosts, presentSummaries, PublicPost, PublicPostSummary } from './present.ts';
import { siteReads, siteWrites } from './site.ts';
import { live } from '../trash/live.ts';

/** `a,b,c` in a query string. */
const IdList = z
  .string()
  .max(5000)
  .transform((value) =>
    value
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean),
  );

const Flag = z.enum(['true', 'false']).transform((value) => value === 'true');

/** The language asked for, or the website's default; it must be one the website offers. */
export const siteLanguage = (website: Website, asked?: string) => {
  const language = asked ?? website.language;

  if (!website.languages.includes(language)) {
    throw new ORPCError('BAD_REQUEST', { message: `This website has no ${language} version` });
  }

  return language;
};

const published = eq(posts.status, 'published');

/** A list's `summary=true`: each post without its body and the other fields that grow with it. */
const Summary = Flag.optional().describe(
  'true leaves content, customFieldsData, customFieldsMap, images, documents, attachments and pdfAttachment out of each post',
);

/** The posts pinned to the top of a list of one category; a list of several has none. */
const pinsOf = async (tx: Tx, website: Website, categoryIds: string[] | undefined) => {
  const [only, ...more] = categoryIds ?? [];

  if (!only || more.length) return [];

  const [category] = await tx
    .select({ pinnedPostIds: categories.pinnedPostIds })
    .from(categories)
    .where(and(eq(categories.websiteId, website.id), eq(categories.id, only), live(categories)));

  return category?.pinnedPostIds ?? [];
};

const list = siteReads
  .route({ method: 'GET', path: '/posts', summary: 'Published posts' })
  .input(
    PostFilter.omit({ websiteId: true, status: true }).extend({
      page: z.coerce.number().int().min(1).default(1),
      perPage: z.coerce.number().int().min(1).max(100).default(20),
      featured: Flag.optional(),
      categoryIds: IdList.optional(),
      tagIds: IdList.optional(),
      summary: Summary,
    }),
  )
  .output(
    z.object({
      // The whole post first: a summary lacks its fields, so it only matches the second.
      posts: z.array(
        z.union([PublicPost.extend(Translated), PublicPostSummary.extend(Translated)]),
      ),
      totalCount: z.number(),
      language: z.string(),
    }),
  )
  .handler(async ({ input, context: { tx, website } }) => {
    const language = siteLanguage(website, input.language);

    // The default language is the post itself: no translation to search.
    const searchLanguage = language === website.language ? undefined : language;

    const filter = { ...input, websiteId: website.id, language: searchLanguage };
    const options = { pinned: await pinsOf(tx, website, input.categoryIds) };

    if (input.summary) {
      const found = await findPostSummaries(tx, filter, [published], options);
      const rows = await summariesInLanguage(tx, 'post', found.posts, language, website.language);

      return {
        posts: await presentSummaries(tx, website, rows),
        totalCount: found.totalCount,
        language,
      };
    }

    const found = await findPosts(tx, filter, [published], options);
    const rows = await inLanguage(tx, 'post', found.posts, language, website.language);

    return {
      posts: await presentPosts(tx, website, rows),
      totalCount: found.totalCount,
      language,
    };
  });

const MostViewed = MostViewedInput.omit({ websiteId: true }).extend({
  days: z.coerce.number().int().min(1).default(7),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  summary: Summary,
});

const mostViewedPosts = siteReads
  .route({ method: 'GET', path: '/posts/most-viewed', summary: 'Most viewed published posts' })
  .input(MostViewed)
  .output(
    z.array(
      z.union([
        PublicPost.extend({ recentViewCount: z.number(), ...Translated }),
        PublicPostSummary.extend({ recentViewCount: z.number(), ...Translated }),
      ]),
    ),
  )
  .handler(async ({ input, context: { tx, website } }) => {
    const language = siteLanguage(website, input.language);
    const query = { ...input, websiteId: website.id };

    if (input.summary) {
      const found = await mostViewedSummaries(tx, query, [published]);

      return presentSummaries(
        tx,
        website,
        await summariesInLanguage(tx, 'post', found, language, website.language),
      );
    }

    const rows = await mostViewed(tx, query, [published]);

    return presentPosts(
      tx,
      website,
      await inLanguage(tx, 'post', rows, language, website.language),
    );
  });

/** A published post by the website's address field, or by `by`. */
const findPublished = async (tx: Tx, website: Website, key: string, by = website.postUrlField) => {
  if (by === 'number' && !/^\d+$/u.test(key)) return undefined;

  const match = {
    id: eq(posts.id, key),
    slug: eq(posts.slug, key),
    number: eq(posts.number, Number(key)),
  }[by];

  const [post] = await tx
    .select(postColumns)
    .from(posts)
    .where(and(eq(posts.websiteId, website.id), published, notTrashed, match));

  return post;
};

const get = siteReads
  .route({ method: 'GET', path: '/posts/{key}', summary: 'One published post' })
  .input(
    z.object({
      key: z.string().min(1).max(500),
      by: z.enum(POST_URL_FIELDS).optional(),
      language: Language.optional(),
    }),
  )
  .output(PublicPost.extend(Translated))
  .handler(async ({ input, context: { tx, website } }) => {
    const language = siteLanguage(website, input.language);
    const post = await findPublished(tx, website, input.key, input.by);

    if (!post) throw new ORPCError('NOT_FOUND', { message: 'No such post' });

    const translated = await inLanguageOne(tx, 'post', post, language, website.language);
    const [presented] = await presentPosts(tx, website, [translated]);

    if (!presented) throw new ORPCError('NOT_FOUND', { message: 'No such post' });

    return presented;
  });

/** Call once per visit: the post's total and today's count go up by one. */
const view = siteReads
  .route({ method: 'POST', path: '/posts/{id}/views', summary: 'Count a view' })
  .input(z.object({ id: z.string().min(1).max(100) }))
  .output(Post.pick({ id: true, viewCount: true }))
  .handler(async ({ input, context: { tx, website } }) => {
    const post = await findPublished(tx, website, input.id, 'id');

    if (!post) throw new ORPCError('NOT_FOUND', { message: 'No such post' });

    await countView(tx, { id: post.id, orgId: website.orgId });

    return { id: post.id, viewCount: post.viewCount + 1 };
  });

const reaction = siteReads
  .route({ method: 'POST', path: '/posts/{id}/reactions', summary: 'Add or take back a reaction' })
  .input(
    z.object({
      id: z.string().min(1).max(100),
      reaction: z.enum(REACTIONS),
      action: z.enum(['add', 'remove']).default('add'),
    }),
  )
  .output(Post.pick({ id: true, reactionCounts: true }))
  .handler(async ({ input, context: { tx, website } }) => {
    const post = await findPublished(tx, website, input.id, 'id');

    if (!post) throw new ORPCError('NOT_FOUND', { message: 'No such post' });

    return react(tx, post, website, { reaction: input.reaction, add: input.action === 'add' });
  });

/**
 * A post from the website's server. With a signed-in customer's token it is theirs, and its status
 * defaults to the website's. Without, it has no author, so it waits as a draft for an editor to
 * credit and publish it.
 */
const create = siteWrites
  .route({
    method: 'POST',
    path: '/posts',
    summary: 'Add a post (write key); without a customer token it is saved as a draft',
  })
  .input(PostFields.extend({ title: z.string().trim().min(1).max(1000) }))
  .output(PublicPost)
  .handler(async ({ input, context: { tx, website, customer } }) => {
    const post = await createPost(
      tx,
      website,
      { ...input, status: customer ? (input.status ?? website.defaultPostStatus) : 'draft' },
      customer ? { kind: 'customer', id: customer.customerId } : { kind: 'website', id: null },
      await typeIdOf(tx, website.id, input.type ?? 'post'),
    );

    await publishPostCreated(tx, null, post);
    await recordPostEvents(tx, website.orgId, null, createdEvents(post));

    const [presented] = await presentPosts(tx, website, [post]);

    if (!presented) throw new ORPCError('INTERNAL_SERVER_ERROR');

    return presented;
  });

export const publicPosts = { list, mostViewedPosts, get, view, reaction, create };
