import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import type { Tx } from '#/db/client.ts';
import { REACTIONS } from '#/db/enums.ts';
import { fieldGroups } from '#/db/schema/pages.ts';
import { categories, postTypes, tags } from '#/db/schema/posts.ts';
import type { CustomFieldValue } from '#/db/schema/shapes.ts';
import type { Website } from '../access.ts';
import { Category } from '../categories/categories.ts';
import type { FieldGroup } from '../field-groups/field-groups.ts';
import { fieldGroupColumns } from '../field-groups/field-groups.ts';
import { Post } from '../posts/query.ts';
import { reactionsOf } from '../posts/views.ts';
import { Tag } from '../tags/tags.ts';
import { live } from '../trash/live.ts';
import { memberBylines } from './authors.ts';
import {
  PublicAttachment,
  PublicMedia,
  publicUrlOf,
  withPublicCover,
  withPublicFile,
  withPublicMedia,
  withPublicUrls,
} from './file-urls.ts';

type Group = z.infer<typeof FieldGroup>;

const FILE_FIELDS = new Set(['file', 'image', 'gallery']);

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
  ...PublicMedia,
  /** The picture a share shows: the SEO image, or the thumbnail without one. */
  seoImage: PublicAttachment.nullable(),
});

/** The body and the other fields that grow with it, which a `summary=true` list leaves out. */
const HEAVY = {
  content: true,
  customFieldsData: true,
  customFieldsMap: true,
  images: true,
  documents: true,
  attachments: true,
  pdfAttachment: true,
} as const;

/** `content` may not be there, so a whole post that fails its check never passes as a summary. */
export const PublicPostSummary = PublicPost.omit(HEAVY).extend({
  content: z.never().optional(),
});

/** A post's row without the columns of `HEAVY`. */
type SummaryRow = Omit<Post, Exclude<keyof typeof HEAVY, 'customFieldsMap'>>;

/** Where a field group shows. */
interface Owner {
  id: string;
  kind: 'post' | 'page' | 'category';
  type?: string;
  categoryIds?: string[];
}

const showsOn = (group: Group, owner: Owner) => {
  switch (owner.kind) {
    case 'post':
      return (
        group.postTypeIds.includes(owner.type ?? 'post') ||
        group.postIds.includes(owner.id) ||
        group.categoryIds.some((id) => owner.categoryIds?.includes(id))
      );
    case 'page':
      return group.pageIds.includes(owner.id) || group.postTypeIds.includes('page');
    case 'category':
      return group.categoryIds.includes(owner.id) || group.postTypeIds.includes('category');
  }
};

/** `{ groupCode: { fieldCode: value } }` for the groups that show on the object; a missing value is null. */
export const customFieldsMap = (
  orgId: string,
  groups: Group[],
  owner: Owner,
  values: CustomFieldValue[],
) => {
  const byField = new Map(values.map((value) => [value.field, value.value]));

  const valueOf = (field: Group['fields'][number]) => {
    const value = byField.get(field.id) ?? null;

    return FILE_FIELDS.has(field.type) ? withPublicUrls(orgId, value) : value;
  };

  return Object.fromEntries(
    groups
      .filter((group) => showsOn(group, owner))
      .map((group) => [
        group.code,
        Object.fromEntries(group.fields.map((field) => [field.code, valueOf(field)])),
      ]),
  );
};

export const websiteFieldGroups = (tx: Tx, websiteId: string) =>
  tx.select(fieldGroupColumns).from(fieldGroups).where(eq(fieldGroups.websiteId, websiteId));

type PresentingWebsite = Pick<Website, 'id' | 'orgId' | 'postReactions'>;

/** Reads once what `rows` name, and answers how to present each without its heavy fields. */
const summaryOf = async (tx: Tx, website: PresentingWebsite, rows: SummaryRow[]) => {
  const { id: websiteId, orgId } = website;
  const categoryIds = [...new Set(rows.flatMap((row) => row.categoryIds))];
  const tagIds = [...new Set(rows.flatMap((row) => row.tagIds))];

  const memberIds = rows.flatMap((row) =>
    row.authorKind === 'member' && row.authorId && !row.authorName ? [row.authorId] : [],
  );

  const [categoryRows, tagRows, typeRows, bylines] = await Promise.all([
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
  ]);

  const categoryById = new Map(categoryRows.map((row) => [row.id, row]));
  const tagById = new Map(tagRows.map((row) => [row.id, row]));
  const typeById = new Map(typeRows.map((row) => [row.id, row]));

  return <T extends SummaryRow>(post: T) => {
    const byline = post.authorName ? undefined : bylines.get(post.authorId ?? '');

    return {
      ...post,
      ...withPublicCover(orgId, post),
      authorName: post.authorName ?? byline?.name ?? null,
      authorAvatarUrl: byline?.avatarUrl ? publicUrlOf(orgId, byline.avatarUrl) : null,
      type: typeById.get(post.type)?.code ?? 'post',
      seoTitle: post.seoTitle || post.title,
      seoDescription: post.seoDescription || post.excerpt,
      reactions: reactionsOf(post, website),
      seoImage: withPublicFile(orgId, post.seoImage ?? post.thumbnail),
      categories: post.categoryIds.flatMap((id) => categoryById.get(id) ?? []),
      tags: post.tagIds.flatMap((id) => tagById.get(id) ?? []),
    };
  };
};

/** Posts as a `summary=true` list shows them: `presentPosts` without the heavy fields. */
export const presentSummaries = async <T extends SummaryRow>(
  tx: Tx,
  website: PresentingWebsite,
  rows: T[],
) => rows.map(await summaryOf(tx, website, rows));

/**
 * Posts as websites see them: their categories, tags and type spelled out,
 * custom fields by code, SEO text that falls back to the title and excerpt, and a member's
 * post signed with the name and photo on their profile.
 */
export const presentPosts = async <T extends Post>(
  tx: Tx,
  website: PresentingWebsite,
  rows: T[],
) => {
  const { id: websiteId, orgId } = website;

  const [groups, summary] = await Promise.all([
    websiteFieldGroups(tx, websiteId),
    summaryOf(tx, website, rows),
  ]);

  return rows.map((post) => ({
    ...withPublicMedia(orgId, summary(post)),
    customFieldsMap: customFieldsMap(
      orgId,
      groups,
      { id: post.id, kind: 'post', type: post.type, categoryIds: post.categoryIds },
      post.customFieldsData,
    ),
  }));
};
