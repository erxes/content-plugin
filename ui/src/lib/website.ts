import { useQuery } from '@tanstack/react-query';
import { stored } from 'erxes-ui';
import { createContext, use } from 'react';
import { useParams } from 'react-router-dom';
import { z } from 'zod';
import { useAccess } from './access.tsx';
import { orpc } from '~/orpc.ts';

/** `/content/cms/<website>/…`: the website a page belongs to. */
export const websitePath = (websiteId: string, path = '') =>
  `/content/cms/${websiteId}${path ? `/${path}` : ''}`;

/** The website in the address; every page under `cms/:websiteId` has one. */
export const useWebsiteId = () => useParams<{ websiteId: string }>().websiteId ?? '';

/** The website whose record a form in core's side panel changes, where the address names none. */
export const FieldsWebsite = createContext('');

/** The website a form's fields are for: they pick its posts and pages, and files of its library. */
export const useFieldsWebsiteId = () => {
  const given = use(FieldsWebsite);
  const open = useWebsiteId();

  return given || open;
};

/** The website in the address, with its languages and post address settings. */
export const useWebsite = () => {
  const websiteId = useWebsiteId();

  const query = useQuery({
    ...orpc.websites.get.queryOptions({ input: { id: websiteId } }),
    enabled: Boolean(websiteId),
  });

  return { websiteId, website: query.data, loading: query.isPending, error: query.error };
};

/**
 * Whether the website is a newsroom: the review step, banners, the watermark, the dateline and
 * the full reports show only on one. True until the website loads, so nothing flickers away.
 */
export const isNewsroom = (website: { kind: string } | undefined) =>
  website ? website.kind === 'news' : true;

/** A website by its id, for the sidebar, which sits outside the website's own pages. */
export const useWebsiteQuery = (websiteId: string) =>
  useQuery({
    ...orpc.websites.get.queryOptions({ input: { id: websiteId } }),
    enabled: Boolean(websiteId),
  }).data;

/** Whether the website has its media library on (settings › Media). False until it loads. */
export const useMediaOn = (websiteId: string) => useWebsiteQuery(websiteId)?.mediaEnabled === true;

/** Whether the open website is a newsroom (`isNewsroom`). */
export const useNewsroom = () => isNewsroom(useWebsite().website);

/** The website this browser opened last, for links that name none; null when there is none. */
export const lastWebsiteState = stored({
  key: 'erxes:content:last-website',
  schema: z.string().nullable(),
  initial: null,
});

/** The organisation's websites, by name, each saying whether this member may open it. */
export const useWebsites = () => {
  const { can, loading } = useAccess();
  const enabled = can('post.view');

  const { data = [], isPending } = useQuery({
    ...orpc.websites.list.queryOptions(),
    enabled,
  });

  return { websites: enabled ? data : [], loading: loading || (enabled && isPending) };
};

/** The pages every website has; a post type's own list, a record or a form is the website's. */
const SECTIONS = [
  'posts',
  'pages',
  'categories',
  'tags',
  'media',
  'menus',
  'review',
  'banners',
  'activity',
];

/**
 * The page of a website the address is on, without a record (`tags`, `settings/permissions`),
 * so switching websites opens the same page of the other one; its posts when the page is this
 * website's own, such as one post or a post type's list.
 */
export const sectionOf = (pathname: string) => {
  const [first = '', second = ''] = pathname.split('/').slice(4);

  if (first === 'settings') return second ? `settings/${second}` : 'settings';

  return SECTIONS.includes(first) ? first : 'posts';
};
