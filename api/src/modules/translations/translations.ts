import type { PluginMember } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { TRANSLATABLE, type Translatable } from '#/db/enums.ts';
import { posts } from '#/db/schema/posts.ts';
import { translations } from '#/db/schema/translations.ts';
import { reads, writes } from '#/orpc.ts';
import { canWriteIn, openWebsite, requireAny, requireLanguage } from '../access.ts';
import { allowedFields, seesCustomFields } from '../custom-fields.ts';
import { postScopes, requirePostAccess } from '../post-scope.ts';
import { Id } from '../inputs.ts';
import { Removed, Translation } from '../outputs.ts';
import { translating } from './activity.ts';
import { TranslationInput, translationsOf, upsertTranslation } from './fields.ts';
import { websiteOfObject } from './owner.ts';

/**
 * The object's website, opened for the member. A post also needs `edit` and
 * author access to change; everything else needs `website.manage`.
 */
const openObject = async (
  tx: Tx,
  member: PluginMember,
  objectType: Translatable,
  objectId: string,
  change: boolean,
) => {
  const websiteId = await websiteOfObject(tx, objectType, objectId);

  if (!websiteId) throw new ORPCError('NOT_FOUND', { message: `No such ${objectType}` });

  const website = await openWebsite(tx, member, websiteId);

  if (objectType === 'post') {
    const [post] = await tx
      .select({
        websiteId: posts.websiteId,
        type: posts.type,
        authorId: posts.authorId,
        categoryIds: posts.categoryIds,
        reviewRequestedAt: posts.reviewRequestedAt,
        reviewerId: posts.reviewerId,
        reviewRequestedBy: posts.reviewRequestedBy,
      })
      .from(posts)
      .where(eq(posts.id, objectId));

    if (!post) throw new ORPCError('NOT_FOUND', { message: 'No such post' });

    requirePostAccess(member, await postScopes(tx, member, [websiteId]), post);

    if (change) requireAny(member, PERMISSIONS.edit, PERMISSIONS.approve);
  } else if (change) {
    requireAny(member, PERMISSIONS.manage);
  }

  return website;
};

const Target = z.object({ objectType: z.enum(TRANSLATABLE), objectId: Id });

/** The object's translations in the languages the member may work in. */
const list = reads(PERMISSIONS.view)
  .route({
    summary:
      "Lists a post's, category's, tag's, page's or menu entry's translations in the languages the member may write in",
  })
  .input(Target)
  .output(z.array(Translation))
  .handler(async ({ input, context: { tx, member } }) => {
    await openObject(tx, member, input.objectType, input.objectId, false);

    const rows = await translationsOf(tx, input.objectType, input.objectId);

    return rows.filter((row) => canWriteIn(member, row.language));
  });

const upsert = writes(PERMISSIONS.view)
  .route({
    summary:
      "Saves a post's, category's, tag's, page's or menu entry's text in a language other than the website's default",
  })
  .input(Target.extend(TranslationInput.shape))
  .output(Translation)
  .handler(async ({ input: { objectType, objectId, ...translation }, context: { tx, member } }) => {
    const website = await openObject(tx, member, objectType, objectId, true);

    requireLanguage(member, translation.language);

    if (translation.language === website.language) {
      throw new ORPCError('BAD_REQUEST', {
        message: 'The default language is the object itself: change it there',
      });
    }

    if (!website.languages.includes(translation.language)) {
      throw new ORPCError('BAD_REQUEST', {
        message: `This website has no ${translation.language} version`,
      });
    }

    return translating(tx, member, website, objectType, objectId, () =>
      upsertTranslation(
        tx,
        { orgId: member.orgId, websiteId: website.id, objectType, objectId },
        allowedFields(member, translation),
      ),
    );
  });

const remove = writes(PERMISSIONS.view)
  .route({
    summary:
      "Deletes one translation by its id; custom values the member can't see stay, without its text",
  })
  .input(z.object({ id: Id }))
  .output(Removed)
  .handler(async ({ input, context: { tx, member } }) => {
    const [row] = await tx.select().from(translations).where(eq(translations.id, input.id));

    if (!row) throw new ORPCError('NOT_FOUND', { message: 'No such translation' });

    await openObject(tx, member, row.objectType, row.objectId, true);
    requireLanguage(member, row.language);

    // Values the member doesn't see outlive the text they delete.
    if (row.customFieldsData.length && !seesCustomFields(member)) {
      await tx
        .update(translations)
        .set({
          title: '',
          content: '',
          excerpt: '',
          slug: '',
          seoTitle: '',
          seoDescription: '',
          updatedAt: new Date(),
        })
        .where(eq(translations.id, input.id));
    } else {
      await tx.delete(translations).where(eq(translations.id, input.id));
    }

    return { id: input.id };
  });

export const translationProcedures = { list, upsert, remove };
