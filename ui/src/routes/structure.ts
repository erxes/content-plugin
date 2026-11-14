import { page, type PageRoute } from './route.ts';

const tags = () => import('../pages/tags/TagsPage.tsx');
const postTypes = () => import('../pages/post-types/PostTypesPage.tsx');

/** What shapes a website: pages, categories, tags, menus, post types and custom fields. */
export const STRUCTURE_ROUTES: PageRoute[] = [
  { path: 'tags', Component: page(tags, 'TagsPage'), action: 'post.view' },
  {
    path: 'custom-types',
    Component: page(postTypes, 'PostTypesPage'),
    action: 'website.manage',
  },
];
