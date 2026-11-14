import { type ComponentType, lazy } from 'react';

export interface PageRoute {
  /** Under `/content/websites/:websiteId/`. */
  path: string;
  Component: ComponentType;
  /** The permission that opens the page, without `content.`; `none` for any member. */
  action: string;
}

/** Loads a page's named export on first visit, so each page ships as its own chunk. */
export const page = <K extends string>(loader: () => Promise<Record<K, ComponentType>>, name: K) =>
  lazy(async () => ({ default: (await loader())[name] }));
