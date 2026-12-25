import { compileFilter, type FilterFields, FilterParam } from '@erxes/plugin-sdk/filter';
import type { PluginMember } from '@erxes/plugin-sdk';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import type { PostStatus } from '#/db/enums.ts';
import { posts } from '#/db/schema/posts.ts';
import { reads, writes } from '#/orpc.ts';
import {
  canWriteIn,
  openWebsite,
  readingLanguage,
  requireAny,
  requireLanguage,
  workingLanguage,
  type Website,
} from '../access.ts';
import { allowedFields } from '../custom-fields.ts';
import { postScopes, requireType, scopedCategories, visibleOn } from '../post-scope.ts';
import { Id, Language } from '../inputs.ts';
import { asksOnly, takeLanguage } from '../list-filter.ts';
import { EditingBy, InLanguage, Translated } from '../outputs.ts';
import {
  inLanguage,
  inLanguageOne,
  translationsOf,
  upsertTranslation,
} from '../translations/fields.ts';
import { publishPostChanged, publishPostCreated } from './activity.ts';
import { requireAuthorChoice } from './authors.ts';
import { requireNotEditedByOther, withEditors } from '../locks/editors.ts';
import { approveReviews, waitingFor } from '../reviews/notices.ts';
import { recordRevision, textIn } from '../revisions/record.ts';
import { watchTranslations } from '../activity.ts';
import { createdEvents, recordPostEvents, savedEvents } from './events.ts';
import { openPost } from './open.ts';
import { postUrl } from './path.ts';
import { findPosts, Post, PostFilter, typeIdOf } from './query.ts';
import { createPost, PostFields, updatePost } from './service.ts';

/**
 * Publishing, scheduling or archiving is an approval; any other change is an edit. A writer who
 * may publish also publishes a draft of theirs, as they could have when they wrote it.
 */
export const requireStatusChange = (
  member: PluginMember,
  status: PostStatus | undefined,
  before?: PostStatus,
) => {
  if (status === 'published' && before === 'draft' && member.can(PERMISSIONS.publish)) return;

  if (status && status !== 'draft') requireAny(member, PERMISSIONS.approve);
  else requireAny(member, PERMISSIONS.edit, PERMISSIONS.approve);
};

/**
 * Who may write what: with `publish` alone a post goes live unless the writer keeps it a draft;
 * with `approve` too the writer picks; with only `submit` it waits as a draft.
 */
const statusOnCreate = (member: PluginMember, website: Website, asked?: PostStatus): PostStatus => {
  const canPublish = member.can(PERMISSIONS.publish) || member.role === 'owner';
  const canApprove = member.can(PERMISSIONS.approve) || member.role === 'owner';

  if (canPublish && !canApprove) return asked === 'draft' ? 'draft' : 'published';

  if (canPublish) return asked ?? website.defaultPostStatus;

  return 'draft';
};

const languagesOf = (fields: PostFields) => (fields.translations ?? []).map((t) => t.language);

/**
 * The member to credit the post to; a writer is its author unless an editor picks another, or null
 * for a post with no author.
 */
const AuthorId = Id.nullable().optional();

/** What the posts list's filter bar narrows by, at `subject.<field>`. */
const POST_FIELDS = {
  'subject.title': { type: 'text', expr: posts.title },
  'subject.slug': { type: 'text', expr: posts.slug },
  'subject.status': { type: 'select', expr: posts.status },
  'subject.stage': { type: 'select', expr: posts.stage },
  'subject.type': { type: 'select', expr: posts.type },
  'subject.categoryIds': { type: 'select', expr: posts.categoryIds, array: true },
  'subject.tagIds': { type: 'select', expr: posts.tagIds, array: true },
  'subject.authorId': { type: 'member', expr: posts.authorId },
  'subject.featured': { type: 'boolean', expr: posts.featured },
  'subject.publishedAt': { type: 'date', expr: posts.publishedAt },
  'subject.scheduledAt': { type: 'date', expr: posts.scheduledAt },
  'subject.createdAt': { type: 'date', expr: posts.createdAt },
  'subject.updatedAt': { type: 'date', expr: posts.updatedAt },
  'subject.deletedAt': { type: 'date', expr: posts.deletedAt },
  'subject.deletedBy': { type: 'member', expr: posts.deletedBy },
} satisfies FilterFields;

/**
 * A website's posts. `filter` is the filter bar's condition group on `POST_FIELDS` (a member's
 * `me` is the asker); its `subject.language` picks the language the rows are read in.
 */
const list = reads(PERMISSIONS.view)
  .route({
    summary:
      "Lists a website's posts a page at a time, by search, status, type, author, featured or filter, read in the asked language",
  })
  .input(
    PostFilter.extend({
      filter: FilterParam.optional(),
      /** Only the drafts waiting for an editor's review. */
      inReview: z.boolean().optional(),
      /** The Trash: the posts moved there, instead of those in use. */
      trashed: z.boolean().optional(),
    }),
  )
  .output(
    z.object({
      posts: z.array(
        Post.extend({
          ...Translated,
          ...EditingBy,
          /** Where the website shows the post while it is published; null otherwise. */
          publicUrl: z.string().nullable(),
        }),
      ),
      totalCount: z.number(),
      language: z.string(),
    }),
  )
  .handler(async ({ input, context: { tx, member } }) => {
    const { filter, inReview, trashed, ...rest } = input;
    const website = await openWebsite(tx, member, input.websiteId);
    const picked = takeLanguage(filter);
    const language = readingLanguage(member, website, input.language ?? picked.language);

    const found = await findPosts(
      tx,
      // The default language is the post itself: no translation to search.
      { ...rest, language: language === website.language ? undefined : language },
      [
        await visibleOn(tx, member, website.id),
        inReview ? waitingFor(member.userId) : undefined,
        compileFilter(POST_FIELDS, picked.rest, { me: member.userId }),
      ],
      { trashed: trashed ?? asksOnly(picked.rest, 'subject.stage', 'deleted') },
    );

    const read = await inLanguage(tx, 'post', found.posts, language, website.language);

    // The slug is the post's own: a translation has none.
    const urls = new Map(
      found.posts.map((post) => [
        post.id,
        post.status === 'published' ? postUrl(website, post, language) : null,
      ]),
    );

    const edited = await withEditors(tx, 'post', read);

    return {
      ...found,
      language,
      posts: edited.map((post) => ({ ...post, publicUrl: urls.get(post.id) ?? null })),
    };
  });

/** One post in a language, with every translation the member may work in. */
const get = reads(PERMISSIONS.view)
  .route({
    summary: 'Returns one post in a language, with its translations the member may write in',
  })
  .input(z.object({ id: Id, language: Language.optional() }))
  .output(
    z.object({
      post: Post.extend(Translated),
      ...InLanguage,
      /** Where the website shows the post while it is published; null otherwise. */
      publicUrl: z.string().nullable(),
    }),
  )
  .handler(async ({ input, context: { tx, member } }) => {
    const { post: found, website } = await openPost(tx, member, input.id);
    const language = readingLanguage(member, website, input.language);
    const post = await inLanguageOne(tx, 'post', found, language, website.language);
    const translations = await translationsOf(tx, 'post', found.id);

    return {
      post,
      language,
      translations: translations.filter((t) => canWriteIn(member, t.language)),
      publicUrl: found.status === 'published' ? postUrl(website, found, language) : null,
    };
  });

/**
 * A new post. Written in another language than the website's default, the
 * text is kept both on the post (so it is never empty) and as that language.
 */
const create = writes(PERMISSIONS.view)
  .route({
    summary:
      'Creates a post on a website: with `publish` alone it goes live at once, with `approve` too it takes the asked status, with only `submit` it waits as a draft',
  })
  .input(
    PostFields.extend({
      websiteId: Id,
      title: z.string().trim().min(1).max(1000),
      language: Language.optional(),
      authorId: AuthorId,
    }),
  )
  .output(Post)
  .handler(
    async ({
      input: { websiteId, language: asked, authorId, ...asGiven },
      context: { tx, member },
    }) => {
      const fields = allowedFields(member, asGiven);

      requireAny(member, PERMISSIONS.publish, PERMISSIONS.submit);
      requireAuthorChoice(member, authorId, member.userId);

      const website = await openWebsite(tx, member, websiteId, { lock: true });
      const language = workingLanguage(member, website, asked);

      for (const other of languagesOf(fields)) requireLanguage(member, other);

      const type = await typeIdOf(tx, websiteId, fields.type ?? 'post');
      const scopes = await postScopes(tx, member, [websiteId]);

      requireType(scopes, { websiteId, type });

      const allowed = scopes.categories.get(websiteId) ?? null;
      const categoryIds = scopedCategories(allowed, fields.categoryIds ?? [], []);

      const post = await createPost(
        tx,
        website,
        { ...fields, categoryIds, status: statusOnCreate(member, website, fields.status) },
        { kind: 'member', id: authorId === undefined ? member.userId : authorId },
        type,
      );

      await publishPostCreated(tx, member, post);
      await recordPostEvents(tx, member.orgId, member.userId, createdEvents(post));

      if (language !== website.language) {
        await upsertTranslation(
          tx,
          { orgId: website.orgId, websiteId, objectType: 'post', objectId: post.id },
          {
            language,
            title: fields.title,
            content: fields.content,
            excerpt: post.excerpt,
            customFieldsData: fields.customFieldsData,
          },
        );
      }

      await recordRevision(tx, { website, post, language, before: null, userId: member.userId });

      return post;
    },
  );

const update = writes(PERMISSIONS.view)
  .route({
    summary:
      'Changes a post in a language; a status other than draft needs `approve`, and `scheduledAt`/`publishedAt`/`archiveAt` are ISO date-times',
  })
  .input(PostFields.extend({ id: Id, language: Language.optional(), authorId: AuthorId }))
  .output(Post)
  .handler(async ({ input: { id, language: asked, ...asGiven }, context: { tx, member } }) => {
    const fields = allowedFields(member, asGiven);
    const { post, website, allowed, scopes } = await openPost(tx, member, id, { lock: true });
    const categoryIds = scopedCategories(allowed, fields.categoryIds, post.categoryIds);

    if (fields.type) {
      const type = await typeIdOf(tx, website.id, fields.type);

      requireType(scopes, { websiteId: website.id, type });
    }

    requireStatusChange(member, fields.status, post.status);

    // Dating a post is publishing it: a live post's date is an editor's to change.
    if (fields.publishedAt) requireStatusChange(member, 'published', post.status);
    requireAuthorChoice(member, fields.authorId, post.authorId);
    await requireNotEditedByOther(tx, member, 'post', [id]);

    const language = workingLanguage(member, website, asked);

    for (const other of languagesOf(fields)) requireLanguage(member, other);

    const translations = await watchTranslations(tx, 'post', id);
    const before = await textIn(tx, post, language, website.language);
    const updated = await updatePost(tx, website, post, { ...fields, categoryIds }, language);

    await recordRevision(tx, { website, post: updated, language, before, userId: member.userId });

    await publishPostChanged(tx, member, post, updated, await translations.changed());
    await recordPostEvents(tx, member.orgId, member.userId, savedEvents(post, updated));
    await approveReviews(tx, member, [{ before: post, status: updated.status }]);

    return updated;
  });

export const postProcedures = { list, get, create, update };
