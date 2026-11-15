import type { RouterClient } from '@orpc/server';
import { categoryProcedures } from '#/modules/categories/categories.ts';
import { fieldGroupProcedures } from '#/modules/field-groups/field-groups.ts';
import { kbArticleProcedures } from '#/modules/kb/articles.ts';
import { kbCategoryProcedures } from '#/modules/kb/categories.ts';
import { kbTopicProcedures } from '#/modules/kb/topics.ts';
import { me } from '#/modules/me.ts';
import { menuProcedures } from '#/modules/menus/menus.ts';
import { pageProcedures } from '#/modules/pages/pages.ts';
import { postTypeProcedures } from '#/modules/post-types/post-types.ts';
import { postActionProcedures } from '#/modules/posts/actions.ts';
import { postProcedures } from '#/modules/posts/posts.ts';
import { viewProcedures } from '#/modules/posts/views.ts';
import { tagProcedures } from '#/modules/tags/tags.ts';
import { translationProcedures } from '#/modules/translations/translations.ts';
import { keyProcedures } from '#/modules/websites/keys.ts';
import { websiteProcedures } from '#/modules/websites/websites.ts';

/** Every procedure, served at `/api/rpc/<group>/<name>`. */
export const router = {
  me,
  websites: websiteProcedures,
  websiteKeys: keyProcedures,
  posts: { ...postProcedures, ...postActionProcedures, ...viewProcedures },
  categories: categoryProcedures,
  tags: tagProcedures,
  pages: pageProcedures,
  menus: menuProcedures,
  postTypes: postTypeProcedures,
  fieldGroups: fieldGroupProcedures,
  translations: translationProcedures,
  kbTopics: kbTopicProcedures,
  kbCategories: kbCategoryProcedures,
  kbArticles: kbArticleProcedures,
};

/** The typed client the UI builds (`ui/src/orpc.ts`). */
export type Client = RouterClient<typeof router>;
