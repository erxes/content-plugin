import { addPluginStyles, AppLayout, Spinner } from 'erxes-ui';
import { type ReactNode, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ContentSidebar } from './layout/Sidebar.tsx';
import { AccessGuard } from './lib/access.tsx';
import { registerTranslations, useT } from './lib/i18n.ts';
import { POST_ROUTES } from './routes/posts.ts';
import type { PageRoute } from './routes/route.ts';
import { SETTINGS_ROUTES, WEBSITES_ROUTE } from './routes/settings.ts';
import { STRUCTURE_ROUTES } from './routes/structure.ts';
import { PLUGIN } from './orpc.ts';
import css from './styles.css?inline';

registerTranslations();
addPluginStyles(PLUGIN, css);

const Loading = () => (
  <div className="flex h-full items-center justify-center">
    <Spinner />
  </div>
);

const guarded = ({ path, Component, action }: PageRoute): ReactNode => (
  <Route
    key={path}
    path={path}
    element={
      <AccessGuard action={action}>
        <Component />
      </AccessGuard>
    }
  />
);

const WEBSITE_ROUTES = [...POST_ROUTES, ...STRUCTURE_ROUTES, ...SETTINGS_ROUTES];

/** A website's pages under `/content/cms/:websiteId/*`. */
const WebsitePages = () => (
  <Routes>
    {WEBSITE_ROUTES.map(guarded)}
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
          {guarded(WEBSITES_ROUTE)}
          <Route path="cms/:websiteId/*" element={<WebsitePages />} />
          <Route path="*" element={<Navigate to="/content/cms" replace />} />
        </Routes>
      </Suspense>
    </AppLayout>
  );
};
