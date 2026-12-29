import { AppLayout, Spinner } from 'erxes-ui';
import { type ComponentType, lazy, type ReactNode, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ContentSidebar, SettingsSidebar, WebsiteSettingsLink } from '~/components/Sidebar.tsx';
import { InLastWebsite, WebsiteGate } from '~/components/WebsiteGate.tsx';
import { useT } from '~/i18n/i18n.ts';
import { AccessGuard, useAccess } from '~/lib/access.tsx';
import { addContentStyles } from '~/pluginStyles.ts';
import { useNewsroom, useWebsite, useWebsiteId, websitePath } from '~/lib/website.ts';
import { actionOf, type SectionId, settingsByGroup, settingsPath } from '@/settings/sections.ts';

addContentStyles();

/** Loads a page's named export on first visit, so each page ships as its own chunk. */
const page = <K extends string>(loader: () => Promise<Record<K, ComponentType>>, name: K) =>
  lazy(async () => ({ default: (await loader())[name] }));

const PostsPage = page(() => import('@/posts/PostsPage.tsx'), 'PostsPage');
const ReviewPostsPage = page(() => import('@/posts/PostsPage.tsx'), 'ReviewPostsPage');
const TrashPage = page(() => import('@/posts/TrashPage.tsx'), 'TrashPage');
const trashPage = () => import('@/trash/TrashListPage.tsx');
const PagesTrashPage = page(trashPage, 'PagesTrashPage');
const CategoriesTrashPage = page(trashPage, 'CategoriesTrashPage');
const TagsTrashPage = page(trashPage, 'TagsTrashPage');
const MenusTrashPage = page(trashPage, 'MenusTrashPage');
const PostFormPage = page(() => import('@/posts/PostFormPage.tsx'), 'PostFormPage');
const PagesPage = page(() => import('@/pages/PagesPage.tsx'), 'PagesPage');
const PageFormPage = page(() => import('@/pages/PageFormPage.tsx'), 'PageFormPage');
const CategoriesPage = page(() => import('@/categories/CategoriesPage.tsx'), 'CategoriesPage');
const TagsPage = page(() => import('@/tags/TagsPage.tsx'), 'TagsPage');
const MenusPage = page(() => import('@/menus/MenusPage.tsx'), 'MenusPage');
const PostTypesPage = page(() => import('@/post-types/PostTypesPage.tsx'), 'PostTypesPage');
const RedirectsPage = page(() => import('@/redirects/RedirectsPage.tsx'), 'RedirectsPage');
const CommentsPage = page(() => import('@/comments/CommentsPage.tsx'), 'CommentsPage');
const MediaPage = page(() => import('@/media/MediaPage.tsx'), 'MediaPage');
const FieldGroupsPage = page(() => import('@/field-groups/FieldGroupsPage.tsx'), 'FieldGroupsPage');
const reportsPage = () => import('@/reports/ReportsPage.tsx');
const ReportsPage = page(reportsPage, 'ReportsPage');
const ReportPostsPage = page(reportsPage, 'ReportPostsPage');
const ReportWritersPage = page(reportsPage, 'ReportWritersPage');
const ReportHealthPage = page(reportsPage, 'ReportHealthPage');
const ActivityPage = page(() => import('@/activity-log/ActivityPage.tsx'), 'ActivityPage');

const CategoryReportPage = page(
  () => import('@/reports/CategoryReportPage.tsx'),
  'CategoryReportPage',
);

const WriterReportPage = page(() => import('@/reports/WriterReportPage.tsx'), 'WriterReportPage');
const BannersPage = page(() => import('@/banners/BannersPage.tsx'), 'BannersPage');
const BannerFormPage = page(() => import('@/banners/BannerFormPage.tsx'), 'BannerFormPage');
const BannerReportPage = page(() => import('@/banners/BannerReportPage.tsx'), 'BannerReportPage');
const settingsPage = () => import('@/settings/SettingsPage.tsx');
const WebsitesPage = page(() => import('@/websites/WebsitesPage.tsx'), 'WebsitesPage');
const RecordRoute = page(() => import('@/records/RecordRoutes.tsx'), 'RecordRoute');
const PostRoute = page(() => import('@/records/RecordRoutes.tsx'), 'PostRoute');

/** A settings page that once had its own address among the website's pages. */
const MovedToSettings = ({ id }: { id: SectionId }) => (
  <Navigate to={settingsPath(useWebsiteId(), id)} replace />
);

const PostTypesMoved = () => <MovedToSettings id="post-types" />;

/** The overview, folded into the reports: everyone's for those who see them, else their own. */
const OverviewMoved = () => {
  const websiteId = useWebsiteId();
  const { can, userId } = useAccess();

  const to = can('reports.view') ? 'reports' : userId ? `reports/writers/${userId}` : 'posts';

  return <Navigate to={websitePath(websiteId, to)} replace />;
};

const FieldGroupsMoved = () => <MovedToSettings id="custom-fields" />;

/**
 * A website's pages under `/content/cms/:websiteId/`, at the old addresses. `action` is the
 * permission that opens each, without `content.`.
 */
const WEBSITE_ROUTES: {
  path: string;
  Component: ComponentType;
  action: string;
  /** Only a news website has the page; a company's opens this page of it instead. */
  newsroom?: string;
}[] = [
  { path: 'overview', Component: OverviewMoved, action: 'post.view' },
  { path: 'posts', Component: PostsPage, action: 'post.view' },
  { path: 'review', Component: ReviewPostsPage, action: 'post.view', newsroom: 'posts' },
  // Only members who may delete posts restore them or delete them forever; the website's other
  // things, those who manage it.
  { path: 'trash/posts', Component: TrashPage, action: 'post.delete' },
  { path: 'trash/pages', Component: PagesTrashPage, action: 'website.manage' },
  { path: 'trash/categories', Component: CategoriesTrashPage, action: 'website.manage' },
  { path: 'trash/tags', Component: TagsTrashPage, action: 'website.manage' },
  { path: 'trash/menus', Component: MenusTrashPage, action: 'website.manage' },
  // Reports cover everyone's posts, so only members given them: editors, admins, owners.
  { path: 'reports', Component: ReportsPage, action: 'reports.view' },
  {
    path: 'reports/posts',
    Component: ReportPostsPage,
    action: 'reports.view',
    newsroom: 'reports',
  },
  {
    path: 'reports/writers',
    Component: ReportWritersPage,
    action: 'reports.view',
    newsroom: 'reports',
  },
  {
    path: 'reports/health',
    Component: ReportHealthPage,
    action: 'reports.view',
    newsroom: 'reports',
  },
  { path: 'activity', Component: ActivityPage, action: 'activity.view' },
  // A writer's own report; the API opens anyone else's to those who see everyone's posts.
  {
    path: 'reports/writers/:authorId',
    Component: WriterReportPage,
    action: 'post.view',
    newsroom: 'reports',
  },
  // One category's posts: everyone's, or one writer's from their report.
  {
    path: 'reports/posts/categories/:categoryId',
    Component: CategoryReportPage,
    action: 'reports.view',
  },
  {
    path: 'reports/writers/:authorId/categories/:categoryId',
    Component: CategoryReportPage,
    action: 'post.view',
    newsroom: 'reports',
  },
  { path: 'posts/add', Component: PostFormPage, action: 'post.view' },
  { path: 'posts/detail/:postId', Component: PostFormPage, action: 'post.view' },
  // A post type's own list, from its place in the sidebar.
  { path: 'types/:typeCode', Component: PostsPage, action: 'post.view' },
  // Addresses from before Post types and Custom fields moved into the website's settings.
  { path: 'custom-types', Component: PostTypesMoved, action: 'website.manage' },
  { path: 'custom-fields', Component: FieldGroupsMoved, action: 'website.manage' },
  { path: 'pages', Component: PagesPage, action: 'post.view' },
  { path: 'pages/detail', Component: PageFormPage, action: 'website.manage' },
  { path: 'pages/detail/:pageId', Component: PageFormPage, action: 'post.view' },
  { path: 'categories', Component: CategoriesPage, action: 'post.view' },
  { path: 'tags', Component: TagsPage, action: 'post.view' },
  { path: 'comments', Component: CommentsPage, action: 'comment.moderate' },
  { path: 'media/:folderId?', Component: MediaPage, action: 'post.view' },
  { path: 'menus/:menuId?', Component: MenusPage, action: 'post.view' },
  { path: 'banners', Component: BannersPage, action: 'banner.manage', newsroom: 'posts' },
  {
    path: 'banners/report',
    Component: BannerReportPage,
    action: 'banner.manage',
    newsroom: 'posts',
  },
  { path: 'banners/detail', Component: BannerFormPage, action: 'banner.manage', newsroom: 'posts' },
  {
    path: 'banners/detail/:bannerId',
    Component: BannerFormPage,
    action: 'banner.manage',
    newsroom: 'posts',
  },
];

/** Each page of `SETTINGS_SECTIONS`, under `/content/cms/:websiteId/settings/<id>`. */
const SETTINGS_ROUTES: Record<SectionId, ComponentType> = {
  details: page(settingsPage, 'DetailsSettingsPage'),
  appearance: page(settingsPage, 'AppearanceSettingsPage'),
  languages: page(settingsPage, 'LanguagesSettingsPage'),
  posts: page(settingsPage, 'PostsSettingsPage'),
  'post-types': PostTypesPage,
  'custom-fields': FieldGroupsPage,
  search: page(settingsPage, 'SearchSettingsPage'),
  redirects: RedirectsPage,
  banners: page(settingsPage, 'BannersSettingsPage'),
  members: page(settingsPage, 'MembersSettingsPage'),
  roles: page(settingsPage, 'RolesSettingsPage'),
  api: page(settingsPage, 'WebsiteApiSettingsPage'),
};

/** The action each settings page needs, by its address. */
const SECTION_ACTIONS = new Map<string, string>(
  settingsByGroup().flatMap(({ sections }) =>
    sections.map((section) => [section.id, actionOf(section)]),
  ),
);

/** The settings pages only a news website has. */
const NEWSROOM_SECTIONS = new Set<string>(
  settingsByGroup().flatMap(({ sections }) =>
    sections.flatMap((section) => ('newsroom' in section ? [section.id] : [])),
  ),
);

/** The first settings page the member may open; the refusal when there is none. */
const ToSettingsHome = () => {
  const websiteId = useWebsiteId();
  const { can, loading } = useAccess();
  const first = settingsByGroup(can, useNewsroom()).flatMap(({ sections }) => sections)[0];

  if (loading) return null;

  return first ? (
    <Navigate to={settingsPath(websiteId, first.id)} replace />
  ) : (
    <AccessGuard action="website.manage">{null}</AccessGuard>
  );
};

/** A news website's page; a company's website opens `fallback` of it instead. */
const NewsroomGuard = ({ fallback, children }: { fallback: string; children: ReactNode }) => {
  const { websiteId } = useWebsite();

  return useNewsroom() ? children : <Navigate to={websitePath(websiteId, fallback)} replace />;
};

/** A news website's settings page; a company's website opens its first settings page. */
const NewsroomSettings = ({ id, children }: { id: string; children: ReactNode }) =>
  useNewsroom() || !NEWSROOM_SECTIONS.has(id) ? children : <ToSettingsHome />;

const Loading = () => (
  <div className="flex h-full items-center justify-center">
    <Spinner />
  </div>
);

/** A website's pages under `/content/cms/:websiteId/*`. */
const WebsitePages = () => (
  <Routes>
    {WEBSITE_ROUTES.map(({ path, Component, action, newsroom }) => (
      <Route
        key={path}
        path={path}
        element={
          <AccessGuard action={action}>
            {newsroom ? (
              <NewsroomGuard fallback={newsroom}>
                <Component />
              </NewsroomGuard>
            ) : (
              <Component />
            )}
          </AccessGuard>
        }
      />
    ))}
    <Route path="*" element={<Navigate to="posts" replace />} />
  </Routes>
);

/** A website's settings, in their own layout: the settings sidebar and the way back. */
const WebsiteSettings = () => {
  const t = useT();
  const websiteId = useWebsiteId();
  const { can, loading, failed } = useAccess();

  if (loading) return <Loading />;

  if (!failed && can('post.view') && !settingsByGroup(can).length) {
    return <Navigate to={websitePath(websiteId, 'posts')} replace />;
  }

  return (
    <AppLayout id="content:settings" title={t('Website settings')} sidebar={<SettingsSidebar />}>
      <WebsiteGate>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route index element={<ToSettingsHome />} />
            {Object.entries(SETTINGS_ROUTES).map(([path, Component]) => (
              <Route
                key={path}
                path={path}
                element={
                  <AccessGuard action={SECTION_ACTIONS.get(path) ?? 'website.manage'}>
                    <NewsroomSettings id={path}>
                      <Component />
                    </NewsroomSettings>
                  </AccessGuard>
                }
              />
            ))}
            {/* Permissions became Members and Roles. */}
            <Route path="permissions" element={<MovedToSettings id="members" />} />
            {/* An old address, such as the retired settings/sign-in, opens the first section. */}
            <Route path="*" element={<ToSettingsHome />} />
          </Routes>
        </Suspense>
      </WebsiteGate>
    </AppLayout>
  );
};

/** The content pages, in the content sidebar with the website's settings at its foot. */
const ContentPages = () => {
  const t = useT();

  return (
    <AppLayout
      id="content"
      title={t('Content')}
      sidebar={<ContentSidebar />}
      footer={<WebsiteSettingsLink />}
    >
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
          <Route
            path="cms/:websiteId/*"
            element={
              <WebsiteGate>
                <WebsitePages />
              </WebsiteGate>
            }
          />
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
          <Route path="*" element={<InLastWebsite />} />
        </Routes>
      </Suspense>
    </AppLayout>
  );
};

/**
 * The page module web renders under `/content/*` (loaded as `content_ui/content`). A website's
 * settings have their own layout, as eCommerce's store settings do.
 */
export const Content = () => (
  <Routes>
    <Route path="cms/:websiteId/settings/*" element={<WebsiteSettings />} />
    <Route path="*" element={<ContentPages />} />
  </Routes>
);
