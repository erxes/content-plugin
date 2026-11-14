import { page, type PageRoute } from './route.ts';

const categories = () => import('../pages/categories/CategoriesPage.tsx');
const menus = () => import('../pages/menus/MenusPage.tsx');
const pages = () => import('../pages/pages/PagesPage.tsx');
const pageForm = () => import('../pages/pages/PageFormPage.tsx');
const fieldGroups = () => import('../pages/field-groups/FieldGroupsPage.tsx');
const tags = () => import('../pages/tags/TagsPage.tsx');
const postTypes = () => import('../pages/post-types/PostTypesPage.tsx');

/** What shapes a website: pages, categories, tags, menus, post types and custom fields. */
export const STRUCTURE_ROUTES: PageRoute[] = [
  { path: 'categories', Component: page(categories, 'CategoriesPage'), action: 'post.view' },
  { path: 'menus', Component: page(menus, 'MenusPage'), action: 'post.view' },
  { path: 'pages', Component: page(pages, 'PagesPage'), action: 'post.view' },
  { path: 'pages/detail', Component: page(pageForm, 'PageFormPage'), action: 'website.manage' },
  {
    path: 'pages/detail/:pageId',
    Component: page(pageForm, 'PageFormPage'),
    action: 'post.view',
  },
  { path: 'tags', Component: page(tags, 'TagsPage'), action: 'post.view' },
  {
    path: 'custom-types',
    Component: page(postTypes, 'PostTypesPage'),
    action: 'website.manage',
  },
  {
    path: 'custom-fields',
    Component: page(fieldGroups, 'FieldGroupsPage'),
    action: 'website.manage',
  },
];
