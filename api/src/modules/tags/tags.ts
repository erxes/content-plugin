import {
  compileFilter,
  escapeLike,
  type FilterFields,
  FilterParam,
} from '@erxes/plugin-sdk/filter';
import { cursorPageOf } from '@erxes/core-contract';
import { ORPCError } from '@orpc/server';
import { and, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { posts, tags } from '#/db/schema/posts.ts';
import { reads, writes } from '#/orpc.ts';
import { openWebsite, readingLanguage, workingLanguage, type Website } from '../access.ts';
import { Id, Ids, Language, Name, SlugInput } from '../inputs.ts';
import { CursorQuery, keysetPage } from '../keyset.ts';
import { columnsOf, InLanguage, LANGUAGES_MAX, Removed, Translated } from '../outputs.ts';
import { createSlug, freeSlug } from '../slugs.ts';
import {
  inLanguage,
  inLanguageOne,
  removeTranslations,
  saveTranslations,
  splitChange,
  TranslationInput,
  translationsOf,
  upsertTranslation,
} from '../translations/fields.ts';

const columns = columnsOf(tags);

export const tagColumns = columns;

export const Tag = createSelectSchema(tags).omit({ orgId: true });

const TagFields = z.object({
  name: Name.optional(),
  slug: SlugInput.optional(),
  colorCode: z.string().trim().max(50).optional(),
  translations: z.array(TranslationInput).max(LANGUAGES_MAX).optional(),
});

/** What the tags list's filter bar narrows by. */
const TAG_FIELDS = {
  'subject.name': { type: 'text', expr: tags.name },
  'subject.slug': { type: 'text', expr: tags.slug },
  'subject.createdBy': { type: 'member', expr: tags.createdBy },
  'subject.createdAt': { type: 'date', expr: tags.createdAt },
} satisfies FilterFields;

/**
 * A keyset page of the website's tags by name, in core's shape (`cursorPageOf`): a website may
 * have thousands. `ids` reads the ones a form has picked.
 */
const list = reads(PERMISSIONS.view)
  .input(
    CursorQuery.extend({
      websiteId: Id,
      ids: Ids.optional(),
      language: Language.optional(),
      search: z.string().trim().max(200).optional(),
      filter: FilterParam.optional(),
    }),
  )
  .output(cursorPageOf(Tag.extend(Translated)))
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);
    const language = readingLanguage(member, website, input.language);
    const pattern = input.search ? `%${escapeLike(input.search)}%` : undefined;

    const page = await keysetPage(
      tx,
      {
        table: tags,
        id: tags.id,
        sort: tags.name,
        descending: false,
        scope: eq(tags.websiteId, website.id),
      },
      and(
        input.ids ? inArray(tags.id, input.ids) : undefined,
        pattern ? or(ilike(tags.name, pattern), ilike(tags.slug, pattern)) : undefined,
        compileFilter(TAG_FIELDS, input.filter, { me: member.userId }),
      ),
      input,
      (where, orderBy, limit) =>
        tx
          .select(columns)
          .from(tags)
          .where(where)
          .orderBy(...orderBy)
          .limit(limit),
    );

    return { ...page, data: await inLanguage(tx, 'tag', page.data, language, website.language) };
  });

const openTag = async (tx: Tx, id: string) => {
  const [tag] = await tx.select(columns).from(tags).where(eq(tags.id, id));

  if (!tag) throw new ORPCError('NOT_FOUND', { message: 'No such tag' });

  return tag;
};

const get = reads(PERMISSIONS.view)
  .input(z.object({ id: Id, language: Language.optional() }))
  .output(z.object({ tag: Tag.extend(Translated), ...InLanguage }))
  .handler(async ({ input, context: { tx, member } }) => {
    const found = await openTag(tx, input.id);
    const website = await openWebsite(tx, member, found.websiteId);
    const language = readingLanguage(member, website, input.language);
    const tag = await inLanguageOne(tx, 'tag', found, language, website.language);

    return {
      tag,
      language,
      translations: await translationsOf(tx, 'tag', found.id, website.languages),
    };
  });

export const NewTag = TagFields.extend({ name: Name });

/** Creates a tag on a locked website; the slug is the first free one from the slug or name. */
export const createTag = async (
  tx: Tx,
  website: Website,
  { translations, ...fields }: z.infer<typeof NewTag>,
  createdBy: string | null,
) => {
  const slug = await freeSlug(tx, tags, website.id, createSlug(fields.slug || fields.name));

  const [tag] = await tx
    .insert(tags)
    .values({ ...fields, slug, orgId: website.orgId, websiteId: website.id, createdBy })
    .returning(columns);

  if (!tag) throw new ORPCError('INTERNAL_SERVER_ERROR');

  await saveTranslations(
    tx,
    { orgId: website.orgId, websiteId: website.id, objectType: 'tag', objectId: tag.id },
    translations ?? [],
    website.language,
  );

  return tag;
};

const create = writes(PERMISSIONS.manage)
  .input(NewTag.extend({ websiteId: Id }))
  .output(Tag)
  .handler(async ({ input: { websiteId, ...fields }, context: { tx, member } }) =>
    createTag(tx, await openWebsite(tx, member, websiteId, { lock: true }), fields, member.userId),
  );

/** Renaming in the default language renames the slug too, unless a slug is given. */
const update = writes(PERMISSIONS.manage)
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

      if (translated) await upsertTranslation(tx, target, { language, ...translated });

      const slugFrom = base.slug || base.name;

      const slug = slugFrom
        ? await freeSlug(tx, tags, website.id, createSlug(slugFrom), id)
        : undefined;

      const [tag] = await tx
        .update(tags)
        .set({ ...base, ...(slug ? { slug } : {}), updatedAt: new Date() })
        .where(eq(tags.id, id))
        .returning(columns);

      if (!tag) throw new ORPCError('NOT_FOUND', { message: 'No such tag' });

      await saveTranslations(
        tx,
        target,
        (translations ?? []).filter((t) => t.language !== language),
        website.language,
      );

      return tag;
    },
  );

/** Its posts lose the tag. */
const remove = writes(PERMISSIONS.manage)
  .input(z.object({ id: Id }))
  .output(Removed)
  .handler(async ({ input, context: { tx, member } }) => {
    const existing = await openTag(tx, input.id);

    await openWebsite(tx, member, existing.websiteId);
    await tx
      .update(posts)
      .set({ tagIds: sql`array_remove(${posts.tagIds}, ${input.id})` })
      .where(and(eq(posts.websiteId, existing.websiteId), sql`${input.id} = any(${posts.tagIds})`));
    await removeTranslations(tx, 'tag', [input.id]);
    await tx.delete(tags).where(eq(tags.id, input.id));

    return { id: input.id };
  });

export const tagProcedures = { list, get, create, update, remove };
