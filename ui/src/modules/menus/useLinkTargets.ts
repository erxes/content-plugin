import { useQuery } from '@tanstack/react-query';
import { orpc } from '~/orpc.ts';

export type LinkType = 'url' | 'page' | 'post' | 'category' | 'tag';

export const LINK_TYPES: { value: LinkType; label: string }[] = [
  { value: 'url', label: 'Address' },
  { value: 'page', label: 'Page' },
  { value: 'post', label: 'Post' },
  { value: 'category', label: 'Category' },
  { value: 'tag', label: 'Tag' },
];

const named = (rows: { id: string; name: string }[] = []) =>
  rows.map((row) => ({ value: row.id, label: row.name }));

/** What a menu entry of `linkType` can point at, as choices. */
export const useLinkTargets = (websiteId: string, linkType: LinkType) => {
  const input = { websiteId, perPage: 200 };
  const pages = useQuery({
    ...orpc.pages.list.queryOptions({ input }),
    enabled: linkType === 'page',
  });
  const posts = useQuery({
    ...orpc.posts.list.queryOptions({ input: { websiteId, limit: 100 } }),
    enabled: linkType === 'post',
  });
  const categories = useQuery({
    ...orpc.categories.list.queryOptions({ input }),
    enabled: linkType === 'category',
  });
  const tags = useQuery({ ...orpc.tags.list.queryOptions({ input }), enabled: linkType === 'tag' });

  switch (linkType) {
    case 'page':
      return named(pages.data?.pages);
    case 'post':
      return (posts.data?.data ?? []).map((row) => ({ value: row.id, label: row.title }));
    case 'category':
      return named(categories.data?.categories);
    case 'tag':
      return named(tags.data?.tags);
    case 'url':
      return [];
  }
};
