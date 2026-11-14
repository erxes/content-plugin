import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { POST_STATUSES } from '../../lib/posts.ts';
import { orpc } from '../../orpc.ts';

export const PER_PAGE = 20;
export const ALL = 'all';

/** The list's filters; changing one goes back to the first page. */
const usePostFilters = () => {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(ALL);
  const [type, setType] = useState(ALL);
  const [categoryId, setCategoryId] = useState(ALL);
  const [language, setLanguage] = useState<string>();
  const [page, setPage] = useState(1);
  const reset =
    <T>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setPage(1);
    };

  return {
    values: { search, status, type, categoryId, language, page },
    setSearch: reset(setSearch),
    setStatus: reset(setStatus),
    setType: reset(setType),
    setCategoryId: reset(setCategoryId),
    setLanguage: reset(setLanguage),
    setPage,
  };
};

export type PostFilters = ReturnType<typeof usePostFilters>;

/** One page of the website's posts under the chosen filters. */
export const usePosts = (websiteId: string) => {
  const filters = usePostFilters();
  const { search, status, type, categoryId, language, page } = filters.values;
  const statusFilter = POST_STATUSES.find((value) => value === status);
  const query = useQuery({
    ...orpc.posts.list.queryOptions({
      input: {
        websiteId,
        page,
        perPage: PER_PAGE,
        ...(search ? { search } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(type === ALL ? {} : { type }),
        ...(categoryId === ALL ? {} : { categoryIds: [categoryId] }),
        ...(language ? { language } : {}),
      },
    }),
    placeholderData: keepPreviousData,
  });

  return { filters, query };
};
