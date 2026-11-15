import { AppLayout, Spinner } from 'erxes-ui';
import { type ComponentType, lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ContentSidebar } from '~/components/Sidebar.tsx';
import { useT } from '~/i18n/i18n.ts';
import { AccessGuard } from '~/lib/access.tsx';
import { addContentStyles } from '~/pluginStyles.ts';

addContentStyles();

/** Loads a page's named export on first visit, so each page ships as its own chunk. */
const page = <K extends string>(loader: () => Promise<Record<K, ComponentType>>, name: K) =>
  lazy(async () => ({ default: (await loader())[name] }));

const PostsPage = page(() => import('@/posts/PostsPage.tsx'), 'PostsPage');
const PostFormPage = page(() => import('@/posts/PostFormPage.tsx'), 'PostFormPage');
const PagesPage = page(() => import('@/pages/PagesPage.tsx'), 'PagesPage');
const PageFormPage = page(() => import('@/pages/PageFormPage.tsx'), 'PageFormPage');
const CategoriesPage = page(() => import('@/categories/CategoriesPage.tsx'), 'CategoriesPage');
const TagsPage = page(() => import('@/tags/TagsPage.tsx'), 'TagsPage');
const MenusPage = page(() => import('@/menus/MenusPage.tsx'), 'MenusPage');
const PostTypesPage = page(() => import('@/post-types/PostTypesPage.tsx'), 'PostTypesPage');
const FieldGroupsPage = page(() => import('@/field-groups/FieldGroupsPage.tsx'), 'FieldGroupsPage');
const SettingsPage = page(() => import('@/settings/SettingsPage.tsx'), 'SettingsPage');
const WebsitesPage = page(() => import('@/websites/WebsitesPage.tsx'), 'WebsitesPage');
const RecordRoute = page(() => import('@/records/RecordRoutes.tsx'), 'RecordRoute');
const PostRoute = page(() => import('@/records/RecordRoutes.tsx'), 'PostRoute');

/**
 * A website's pages under `/content/cms/:websiteId/`, at the old addresses. `action` is the
 * permission that opens each, without `content.`.
 */
const WEBSITE_ROUTES: { path: string; Component: ComponentType; action: string }[] = [
  { path: 'posts', Component: PostsPage, action: 'post.view' },
  { path: 'posts/add', Component: PostFormPage, action: 'post.view' },
  { path: 'posts/detail/:postId', Component: PostFormPage, action: 'post.view' },
  { path: 'pages', Component: PagesPage, action: 'post.view' },
  { path: 'pages/detail', Component: PageFormPage, action: 'website.manage' },
  { path: 'pages/detail/:pageId', Component: PageFormPage, action: 'post.view' },
  { path: 'categories', Component: CategoriesPage, action: 'post.view' },
  { path: 'tags', Component: TagsPage, action: 'post.view' },
  { path: 'menus', Component: MenusPage, action: 'post.view' },
  { path: 'custom-types', Component: PostTypesPage, action: 'website.manage' },
  { path: 'custom-fields', Component: FieldGroupsPage, action: 'website.manage' },
  { path: 'settings', Component: SettingsPage, action: 'website.manage' },
];

const Loading = () => (
  <div className="flex h-full items-center justify-center">
    <Spinner />
  </div>
);

/** A website's pages under `/content/cms/:websiteId/*`. */
const WebsitePages = () => (
  <Routes>
    {WEBSITE_ROUTES.map(({ path, Component, action }) => (
      <Route
        key={path}
        path={path}
        element={
          <AccessGuard action={action}>
            <Component />
          </AccessGuard>
        }
      />
    ))}
    <Route path="*" element={<Navigate to="posts" replace />} />
  </Routes>
);

/** The page module web renders under `/content/*` (loaded as `content_ui/content`). */
export const Content = () => {
  const t = useT();

  return (
    <AppLayout id="content" title={t('Content')} sidebar={<ContentSidebar />}>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route
            path="cms"
            element={
              <AccessGuard action="post.view">
                <WebsitesPage />
              </AccessGuard>
            }
          />
          <Route path="cms/:websiteId/*" element={<WebsitePages />} />
          <Route
            path="record/:kind/:id"
            element={
              <AccessGuard action="post.view">
                <RecordRoute />
              </AccessGuard>
            }
          />
          <Route
            path="post/:id"
            element={
              <AccessGuard action="post.view">
                <PostRoute />
              </AccessGuard>
            }
          />
          <Route path="*" element={<Navigate to="/content/cms" replace />} />
        </Routes>
      </Suspense>
    </AppLayout>
  );
};
