import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { orpc } from '~/orpc.ts';

/** `/content/cms/<website>/…`: the website a page belongs to. */
export const websitePath = (websiteId: string, path = '') =>
  `/content/cms/${websiteId}${path ? `/${path}` : ''}`;

/** The website in the address; every page under `cms/:websiteId` has one. */
export const useWebsiteId = () => useParams<{ websiteId: string }>().websiteId ?? '';

/** The website in the address, with its languages and post address settings. */
export const useWebsite = () => {
  const websiteId = useWebsiteId();

  const query = useQuery({
    ...orpc.websites.get.queryOptions({ input: { id: websiteId } }),
    enabled: Boolean(websiteId),
  });

  return { websiteId, website: query.data, loading: query.isPending, error: query.error };
};
