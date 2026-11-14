import { page, type PageRoute } from './route.ts';

const list = () => import('../pages/posts/PostsPage.tsx');
const form = () => import('../pages/posts/PostFormPage.tsx');

/** Posts: the list, writing and editing, at the old addresses. */
export const POST_ROUTES: PageRoute[] = [
  { path: 'posts', Component: page(list, 'PostsPage'), action: 'post.view' },
  { path: 'posts/add', Component: page(form, 'PostFormPage'), action: 'post.view' },
  { path: 'posts/detail/:postId', Component: page(form, 'PostFormPage'), action: 'post.view' },
];
