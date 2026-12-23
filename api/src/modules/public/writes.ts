import { ORPCError } from '@orpc/server';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import type { Tx } from '#/db/client.ts';
import { TRANSLATABLE } from '#/db/enums.ts';
import { translations } from '#/db/schema/translations.ts';
import { Category, createCategory, NewCategory } from '../categories/categories.ts';
import { createFieldGroup, FieldGroup, NewFieldGroup } from '../field-groups/field-groups.ts';
import { Language } from '../inputs.ts';
import {
  createMenuItem,
  MenuFields,
  MenuItem,
  NewMenuItem,
  openMenuItem,
  removeMenuItem,
  updateMenuItem,
} from '../menus/service.ts';
import { Removed } from '../outputs.ts';
import { createPage, NewPage, Page } from '../pages/pages.ts';
import { createPostType, NewPostType, PostType } from '../post-types/post-types.ts';
import { createTag, NewTag, Tag } from '../tags/tags.ts';
import { translating } from '../translations/activity.ts';
import { TranslationInput, upsertTranslation } from '../translations/fields.ts';
import { websiteOfObject } from '../translations/owner.ts';
import { siteLanguage } from './posts.ts';
import { siteWrites } from './site.ts';

const conflict = (message: string) => () => new ORPCError('CONFLICT', { message });

const addCategory = siteWrites
  .route({ method: 'POST', path: '/categories', summary: 'Add a category (write key)' })
  .input(NewCategory)
  .output(Category)
  .handler(({ input, context: { tx, website } }) => createCategory(tx, website, input, null));

const addTag = siteWrites
  .route({ method: 'POST', path: '/tags', summary: 'Add a tag (write key)' })
  .input(NewTag)
  .output(Tag)
  .handler(({ input, context: { tx, website } }) => createTag(tx, website, input, null));

const addPage = siteWrites
  .route({ method: 'POST', path: '/pages', summary: 'Add a page (write key)' })
  .input(NewPage)
  .output(Page)
  .handler(({ input, context: { tx, website } }) => createPage(tx, website, input, null));

const addMenuItem = siteWrites
  .route({ method: 'POST', path: '/menus', summary: 'Add a menu entry (write key)' })
  .input(NewMenuItem)
  .output(MenuItem)
  .handler(({ input, context: { tx, website } }) => createMenuItem(tx, website, input, null));

/** The entry, if it is this website's. */
const ownMenuItem = async (tx: Tx, websiteId: string, id: string) => {
  const item = await openMenuItem(tx, id);

  if (item.websiteId !== websiteId) {
    throw new ORPCError('NOT_FOUND', { message: 'No such menu entry' });
  }

  return item;
};

const changeMenuItem = siteWrites
  .route({ method: 'PATCH', path: '/menus/{id}', summary: 'Change a menu entry (write key)' })
  .input(MenuFields.extend({ id: z.string().min(1).max(100), language: Language.optional() }))
  .output(MenuItem)
  .handler(async ({ input: { id, language, ...fields }, context: { tx, website } }) =>
    updateMenuItem(
      tx,
      website,
      await ownMenuItem(tx, website.id, id),
      fields,
      siteLanguage(website, language),
      null,
    ),
  );

const removeMenu = siteWrites
  .route({
    method: 'DELETE',
    path: '/menus/{id}',
    summary: 'Move a menu entry and those under it to the Trash (write key)',
  })
  .input(z.object({ id: z.string().min(1).max(100) }))
  .output(Removed)
  .handler(async ({ input, context: { tx, website } }) => {
    return removeMenuItem(tx, website, await ownMenuItem(tx, website.id, input.id), null);
  });

const addPostType = siteWrites
  .route({ method: 'POST', path: '/post-types', summary: 'Add a post type (write key)' })
  .input(NewPostType)
  .output(PostType)
  .handler(({ input, context: { tx, website } }) =>
    createPostType(tx, website, input, conflict('Another post type has this code'), null),
  );

const addFieldGroup = siteWrites
  .route({ method: 'POST', path: '/field-groups', summary: 'Add a field group (write key)' })
  .input(NewFieldGroup)
  .output(FieldGroup)
  .handler(({ input, context: { tx, website } }) =>
    createFieldGroup(tx, website, input, conflict('Another field group has this code'), null),
  );

/** A post, category, tag, page or menu entry in another language than the website's default. */
const translate = siteWrites
  .route({ method: 'PUT', path: '/translations', summary: 'Save a translation (write key)' })
  .input(
    TranslationInput.extend({
      objectType: z.enum(TRANSLATABLE),
      objectId: z.string().min(1).max(100),
    }),
  )
  // The whole row, `orgId` included: websites have read this answer since the API opened.
  .output(createSelectSchema(translations))
  .handler(
    async ({ input: { objectType, objectId, ...translation }, context: { tx, website } }) => {
      if ((await websiteOfObject(tx, objectType, objectId)) !== website.id) {
        throw new ORPCError('NOT_FOUND', { message: `No such ${objectType}` });
      }

      if (siteLanguage(website, translation.language) === website.language) {
        throw new ORPCError('BAD_REQUEST', {
          message: 'The default language is the object itself',
        });
      }

      return translating(tx, null, website, objectType, objectId, () =>
        upsertTranslation(
          tx,
          { orgId: website.orgId, websiteId: website.id, objectType, objectId },
          translation,
        ),
      );
    },
  );

export const publicWrites = {
  addCategory,
  addTag,
  addPage,
  addMenuItem,
  changeMenuItem,
  removeMenu,
  addPostType,
  addFieldGroup,
  translate,
};
