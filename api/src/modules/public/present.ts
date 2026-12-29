import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import type { Tx } from '#/db/client.ts';
import { REACTIONS } from '#/db/enums.ts';
import { fieldGroups } from '#/db/schema/pages.ts';
import { categories, postTypes, tags } from '#/db/schema/posts.ts';
import type { CustomFieldValue, RowField } from '#/db/schema/shapes.ts';
import type { Website } from '../access.ts';
import { Category } from '../categories/categories.ts';
import type { FieldGroup } from '../field-groups/field-groups.ts';
import { fieldGroupColumns } from '../field-groups/field-groups.ts';
import { type RuleTarget, showsOn } from '../field-groups/rules.ts';
import { Post } from '../posts/query.ts';
import { reactionsOf } from '../posts/views.ts';
import { Tag } from '../tags/tags.ts';
import { approvedCounts } from '../comments/counts.ts';
import { live } from '../trash/live.ts';
import { memberBylines } from './authors.ts';
import {
  PublicAttachment,
  PublicMedia,
  publicUrlOf,
  withPublicFile,
  withPublicMedia,
  withPublicUrls,
} from './file-urls.ts';

type Group = z.infer<typeof FieldGroup>;

const FILE_FIELDS = new Set(['file', 'image', 'gallery']);

/** A repeater's rows, each its fields' values by field id. */
const Rows = z.array(z.record(z.string(), z.unknown()));

/** `{ groupCode: { fieldCode: value } }`, from `customFieldsMap`. */
export const CustomFieldsMap = z.record(z.string(), z.record(z.string(), z.unknown()));

/**
 * A post as websites see it (`presentPosts`): its editorial review stays in the team, and
 * `reactions` are the ones it takes, the website's when it sets none.
 */
export const PublicPost = Post.omit({
  reviewRequestedAt: true,
  reviewRequestedBy: true,
  reviewNote: true,
  deletedAt: true,
  deletedBy: true,
}).extend({
  reactions: z.array(z.enum(REACTIONS)),
  categories: z.array(Category.pick({ id: true, name: true, slug: true })),
  tags: z.array(Tag.pick({ id: true, name: true, slug: true, colorCode: true })),
  customFieldsMap: CustomFieldsMap,
  /** The writer's profile photo, for a member's post. */
  authorAvatarUrl: z.string().nullable(),
  /** Whether visitors may comment on it now: the website takes comments and the post does too. */
  commentsOpen: z.boolean(),
  /** Its approved comments, replies included; 0 while the website takes none. */
  commentCount: z.number(),
  ...PublicMedia,
  /** The picture a share shows: the SEO image, or the thumbnail without one. */
  seoImage: PublicAttachment.nullable(),
});

/**
 * `{ groupCode: { fieldCode: value } }` for the groups that show on the object; a missing value is
 * null, and a repeater's a list of `{ fieldCode: value }` rows.
 */
export const customFieldsMap = (
  orgId: string,
  groups: Group[],
  target: RuleTarget,
  values: CustomFieldValue[],
) => {
  const byField = new Map(values.map((value) => [value.field, value.value]));

  const presented = (field: Group['fields'][number] | RowField, value: unknown): unknown => {
    if (field.type === 'repeater' && 'fields' in field) {
      return (Rows.safeParse(value).data ?? []).map((row) =>
        Object.fromEntries(
          field.fields.map((inner) => [inner.code, presented(inner, row[inner.id] ?? null)]),
        ),
      );
    }

    return FILE_FIELDS.has(field.type) ? withPublicUrls(orgId, value) : value;
  };

  const valueOf = (field: Group['fields'][number]) =>
    presented(field, byField.get(field.id) ?? null);

  return Object.fromEntries(
    groups
      .filter((group) => showsOn(group.rules, target))
      .map((group) => [
        group.code,
        Object.fromEntries(group.fields.map((field) => [field.code, valueOf(field)])),
      ]),
  );
};

export const websiteFieldGroups = (tx: Tx, websiteId: string) =>
  tx.select(fieldGroupColumns).from(fieldGroups).where(eq(fieldGroups.websiteId, websiteId));

/**
 * Posts as websites see them: their categories, tags and type spelled out,
 * custom fields by code, SEO text that falls back to the title and excerpt, and a member's
 * post signed with the name and photo on their profile.
 */
export const presentPosts = async <T extends Post>(
  tx: Tx,
  website: Pick<Website, 'id' | 'orgId' | 'postReactions' | 'allowComments'>,
  rows: T[],
) => {
  const { id: websiteId, orgId } = website;
  const categoryIds = [...new Set(rows.flatMap((row) => row.categoryIds))];
  const tagIds = [...new Set(rows.flatMap((row) => row.tagIds))];

  const memberIds = rows.flatMap((row) =>
    row.authorKind === 'member' && row.authorId && !row.authorName ? [row.authorId] : [],
  );

  const [groups, categoryRows, tagRows, typeRows, bylines, commentCounts] = await Promise.all([
    websiteFieldGroups(tx, websiteId),
    categoryIds.length
      ? tx
          .select({ id: categories.id, name: categories.name, slug: categories.slug })
          .from(categories)
          .where(and(inArray(categories.id, categoryIds), live(categories)))
      : [],
    tagIds.length
      ? tx
          .select({ id: tags.id, name: tags.name, slug: tags.slug, colorCode: tags.colorCode })
          .from(tags)
          .where(and(inArray(tags.id, tagIds), live(tags)))
      : [],
    tx
      .select({ id: postTypes.id, code: postTypes.code, label: postTypes.label })
      .from(postTypes)
      .where(eq(postTypes.websiteId, websiteId)),
    memberBylines(orgId, memberIds),
    website.allowComments
      ? approvedCounts(
          tx,
          rows.map((row) => row.id),
        )
      : new Map<string, number>(),
  ]);

  const categoryById = new Map(categoryRows.map((row) => [row.id, row]));
  const tagById = new Map(tagRows.map((row) => [row.id, row]));
  const typeById = new Map(typeRows.map((row) => [row.id, row]));

  return rows.map((post) => {
    const byline = post.authorName ? undefined : bylines.get(post.authorId ?? '');

    return {
      ...withPublicMedia(orgId, post),
      authorName: post.authorName ?? byline?.name ?? null,
      authorAvatarUrl: byline?.avatarUrl ? publicUrlOf(orgId, byline.avatarUrl) : null,
      type: typeById.get(post.type)?.code ?? 'post',
      seoTitle: post.seoTitle || post.title,
      seoDescription: post.seoDescription || post.excerpt,
      reactions: reactionsOf(post, website),
      commentsOpen: website.allowComments && post.commentsOpen,
      commentCount: commentCounts.get(post.id) ?? 0,
      seoImage: withPublicFile(orgId, post.seoImage ?? post.thumbnail),
      categories: post.categoryIds.flatMap((id) => categoryById.get(id) ?? []),
      tags: post.tagIds.flatMap((id) => tagById.get(id) ?? []),
      customFieldsMap: customFieldsMap(
        orgId,
        groups,
        { kind: 'post', type: post.type, categoryIds: post.categoryIds },
        post.customFieldsData,
      ),
    };
  });
};
