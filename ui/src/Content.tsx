import { Route, Routes } from 'react-router-dom';
import { ItemsPage } from './items/ItemsPage.tsx';

/** The page module web renders under `/content/*` (loaded as `content_ui/content`). */
export const Content = () => (
  <Routes>
    <Route index element={<ItemsPage />} />
  </Routes>
);
