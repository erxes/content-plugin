import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import {
  emptyPage,
  NO_PARENT,
  type PageDraft,
  pageDraftOf,
  pageFieldsOf,
  pageValuesOf,
} from '~/lib/pages.ts';
import { descendantsOf, flattenTree } from '~/lib/tree.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';

/** Loads a page (or starts one), the parents it may take, and saves it. */
export const usePageForm = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { pageId } = useParams<{ pageId: string }>();
  const { websiteId, website } = useWebsite();
  const loaded = useQuery({
    ...orpc.pages.get.queryOptions({ input: { id: pageId ?? '' } }),
    enabled: Boolean(pageId),
  });
  const all = useQuery(orpc.pages.list.queryOptions({ input: { websiteId, perPage: 200 } }));
  const page = loaded.data?.page;
  const create = useMutation(orpc.pages.create.mutationOptions());
  const update = useMutation(orpc.pages.update.mutationOptions());
  const rows = all.data?.pages ?? [];
  const excluded = page ? descendantsOf(rows, page.id) : new Set<string>();
  const save = async (draft: PageDraft) => {
    if (page) {
      await update.mutateAsync({ id: page.id, ...pageFieldsOf(draft) });
      await queryClient.invalidateQueries({ queryKey: orpc.pages.key() });

      return;
    }

    const created = await create.mutateAsync({ websiteId, ...pageFieldsOf(draft) });

    await queryClient.invalidateQueries({ queryKey: orpc.pages.key() });
    void navigate(websitePath(websiteId, `pages/detail/${created.id}`), { replace: true });
  };

  return {
    websiteId,
    website,
    page,
    loading: Boolean(pageId) && loaded.isPending,
    notFound: Boolean(pageId) && loaded.isError,
    /** Where the form starts, and where Discard returns. */
    saved: pageValuesOf(page ? pageDraftOf(page) : emptyPage()),
    parents: [
      { value: NO_PARENT, label: 'No parent' },
      ...flattenTree(rows)
        .filter((row) => !excluded.has(row.id))
        .map((row) => ({ value: row.id, label: `${'— '.repeat(row.depth)}${row.name}` })),
    ],
    save,
  };
};

export type PageForm = ReturnType<typeof usePageForm>;
