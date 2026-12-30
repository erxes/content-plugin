import {
  compileFilter,
  escapeLike,
  type FilterFields,
  FilterParam,
} from '@erxes/plugin-sdk/filter';
import { ORPCError } from '@orpc/server';
import { and, asc, count, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { posts, tags } from '#/db/schema/posts.ts';
import { reads, writes } from '#/orpc.ts';
import { openWebsite, readingLanguage, workingLanguage, type Website } from '../access.ts';
import { type Actor, changedFields, trackFields, watchTranslations } from '../activity.ts';
import { Id, Ids, Language, Name, Paging, SlugInput } from '../inputs.ts';
import { columnsOf, InLanguage, Removed, Translated } from '../outputs.ts';
import { checkParent } from '../parents.ts';
import { createSlug, freeSlug, keepFormerSlug } from '../slugs.ts';
import {
  inLanguage,
  inLanguageOne,
  saveTranslations,
  splitChange,
  TranslationInput,
  translationsOf,
  upsertTranslation,
} from '../translations/fields.ts';
import { live } from '../trash/live.ts';
import { publishStructureChanged } from '../websites/activity.ts';

const columns = columnsOf(tags);

export const tagColumns = columns;

export const Tag = createSelectSchema(tags).omit({ orgId: true });

const TagFields = z.object({
  name: Name.optional(),
  slug: SlugInput.optional(),
  colorCode: z.string().trim().max(50).optional(),
  parentId: Id.nullable().optional(),
  translations: z.array(TranslationInput).max(50).optional(),
});

/** What the tags list's filter bar narrows by. */
const TAG_FIELDS = {
  'subject.name': { type: 'text', expr: tags.name },
  'subject.slug': { type: 'text', expr: tags.slug },
  'subject.parentId': { type: 'select', expr: tags.parentId },
  'subject.createdBy': { type: 'member', expr: tags.createdBy },
  'subject.createdAt': { type: 'date', expr: tags.createdAt },
} satisfies FilterFields;

/** A page of the website's tags by name; `ids` reads the ones a form has picked. */
const list = reads(PERMISSIONS.view)
  .route({
    summary:
      "Lists a website's tags by name a page at a time, by search or filter; `ids` reads the given tags",
  })
  .input(
    Paging.extend({
      websiteId: Id,
      ids: Ids.optional(),
      language: Language.optional(),
      search: z.string().trim().max(200).optional(),
      filter: FilterParam.optional(),
      perPage: z.number().int().min(1).max(1000).default(200),
    }),
  )
  .output(z.object({ tags: z.array(Tag.extend(Translated)), totalCount: z.number() }))
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);
    const language = readingLanguage(member, website, input.language);
    const pattern = input.search ? `%${escapeLike(input.search)}%` : undefined;

    const where = and(
      eq(tags.websiteId, website.id),
      live(tags),
      input.ids ? inArray(tags.id, input.ids) : undefined,
      pattern ? or(ilike(tags.name, pattern), ilike(tags.slug, pattern)) : undefined,
      compileFilter(TAG_FIELDS, input.filter, { me: member.userId }),
    );

    const rows = await tx
      .select(columns)
      .from(tags)
      .where(where)
      .orderBy(asc(tags.name))
      .limit(input.perPage)
      .offset((input.page - 1) * input.perPage);

    const [total] = await tx.select({ value: count() }).from(tags).where(where);

    return {
      tags: await inLanguage(tx, 'tag', rows, language, website.language),
      totalCount: total?.value ?? 0,
    };
  });

/** The fields the activity log keeps the changes of. */
const TRACKED = trackFields<keyof z.infer<typeof Tag>>(['name', 'slug', 'parentId', 'colorCode']);

const openTag = async (tx: Tx, id: string) => {
  const [tag] = await tx
    .select(columns)
    .from(tags)
    .where(and(eq(tags.id, id), live(tags)));

  if (!tag) throw new ORPCError('NOT_FOUND', { message: 'No such tag' });

  return tag;
};

const get = reads(PERMISSIONS.view)
  .route({ summary: 'Returns one tag in a language, with its translations' })
  .input(z.object({ id: Id, language: Language.optional() }))
  .output(z.object({ tag: Tag.extend(Translated), ...InLanguage }))
  .handler(async ({ input, context: { tx, member } }) => {
    const found = await openTag(tx, input.id);
    const website = await openWebsite(tx, member, found.websiteId);
    const language = readingLanguage(member, website, input.language);
    const tag = await inLanguageOne(tx, 'tag', found, language, website.language);

    return { tag, language, translations: await translationsOf(tx, 'tag', found.id) };
  });

export const NewTag = TagFields.extend({ name: Name });

/** Creates a tag on a locked website; the slug is the first free one from the slug or name. */
export const createTag = async (
  tx: Tx,
  website: Website,
  { translations, ...fields }: z.infer<typeof NewTag>,
  actor: Actor,
) => {
  if (fields.parentId) await checkParent(tx, tags, website.id, fields.parentId);

  const slug = await freeSlug(tx, 'tag', website.id, createSlug(fields.slug || fields.name));

  const [tag] = await tx
    .insert(tags)
    .values({
      ...fields,
      slug,
      orgId: website.orgId,
      websiteId: website.id,
      createdBy: actor?.userId ?? null,
    })
    .returning(columns);

  if (!tag) throw new ORPCError('INTERNAL_SERVER_ERROR');

  await saveTranslations(
    tx,
    { orgId: website.orgId, websiteId: website.id, objectType: 'tag', objectId: tag.id },
    translations ?? [],
    website.language,
  );
  await publishStructureChanged(tx, actor, website, [
    { objectType: 'tag', objectId: tag.id, objectName: tag.name, action: 'created' },
  ]);

  return tag;
};

const create = writes(PERMISSIONS.manage)
  .route({ summary: 'Creates a tag on a website, at the top level or under a parent tag' })
  .input(NewTag.extend({ websiteId: Id }))
  .output(Tag)
  .handler(async ({ input: { websiteId, ...fields }, context: { tx, member } }) =>
    createTag(tx, await openWebsite(tx, member, websiteId, { lock: true }), fields, member),
  );

/** Renaming in the default language renames the slug too, unless a slug is given. */
const update = writes(PERMISSIONS.manage)
  .route({
    summary:
      'Changes a tag in a language; renaming it in the default language renames its slug too, unless a slug is given',
  })
  .input(TagFields.extend({ id: Id, language: Language.optional() }))
  .output(Tag)
  .handler(
    async ({
      input: { id, language: asked, translations, ...fields },
      context: { tx, member },
    }) => {
      const existing = await openTag(tx, id);
      const website = await openWebsite(tx, member, existing.websiteId, { lock: true });
      const language = workingLanguage(member, website, asked);

      const target = {
        orgId: member.orgId,
        websiteId: website.id,
        objectType: 'tag' as const,
        objectId: id,
      };

      const { base, translated } = splitChange('tag', fields, language, website.language);

      if (base.parentId) await checkParent(tx, tags, website.id, base.parentId, id);

      const texts = await watchTranslations(tx, 'tag', id);

      if (translated) await upsertTranslation(tx, target, { language, ...translated });

      const slugFrom = base.slug || base.name;

      const slug = slugFrom
        ? await freeSlug(tx, 'tag', website.id, createSlug(slugFrom), id)
        : undefined;

      const [tag] = await tx
        .update(tags)
        .set({ ...base, ...(slug ? { slug } : {}), updatedAt: new Date() })
        .where(eq(tags.id, id))
        .returning(columns);

      if (!tag) throw new ORPCError('NOT_FOUND', { message: 'No such tag' });

      await keepFormerSlug(tx, target, existing.slug, tag.slug);
      await saveTranslations(
        tx,
        target,
        (translations ?? []).filter((t) => t.language !== language),
        website.language,
      );
      await publishStructureChanged(tx, member, website, [
        {
          objectType: 'tag',
          objectId: id,
          objectName: tag.name,
          action: 'changed',
          edit: {
            changes: changedFields(existing, tag, TRACKED),
            translated: await texts.changed(),
          },
        },
      ]);

      return tag;
    },
  );

/** Its posts lose the tag for good, restored or not; the tags under it move to the top level. */
const remove = writes(PERMISSIONS.manage)
  .route({
    summary:
      'Moves a tag to the Trash, where it can be restored for 30 days: its posts lose it and the tags under it move to the top level',
  })
  .input(z.object({ id: Id }))
  .output(Removed)
  .handler(async ({ input, context: { tx, member } }) => {
    const existing = await openTag(tx, input.id);
    const website = await openWebsite(tx, member, existing.websiteId);

    await tx
      .update(posts)
      .set({ tagIds: sql`array_remove(${posts.tagIds}, ${input.id})` })
      .where(and(eq(posts.websiteId, existing.websiteId), sql`${input.id} = any(${posts.tagIds})`));
    await tx.update(tags).set({ parentId: null }).where(eq(tags.parentId, input.id));
    await tx
      .update(tags)
      .set({ deletedAt: new Date(), deletedBy: member.userId })
      .where(eq(tags.id, input.id));
    await publishStructureChanged(tx, member, website, [
      { objectType: 'tag', objectId: input.id, objectName: existing.name, action: 'deleted' },
    ]);

    return { id: input.id };
  });

export const tagProcedures = { list, get, create, update, remove };
