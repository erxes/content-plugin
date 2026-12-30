import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { customChange, groupFields, groupsFor } from '~/lib/customFields.ts';
import { useFieldGroups } from '~/lib/useFieldGroups.ts';
import { emptyPage, type PageDraft, pageDraftOf, pageFieldsOf, pageValuesOf } from '~/lib/pages.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';

/** Loads a page (or starts one) and saves it. */
export const usePageForm = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { pageId } = useParams<{ pageId: string }>();
  const { websiteId, website } = useWebsite();

  const loaded = useQuery({
    ...orpc.pages.get.queryOptions({ input: { id: pageId ?? '' } }),
    enabled: Boolean(pageId),
  });

  const page = loaded.data?.page;
  const fieldGroups = useFieldGroups(websiteId);

  const customGroups = groupsFor(fieldGroups.groups, {
    kind: 'page',
    id: page?.id,
    parentId: page?.parentId ?? null,
  });

  /** The page's fields and its custom values, those of groups no longer shown kept. */
  const fieldsOf = (draft: PageDraft) => ({
    ...pageFieldsOf(draft),
    ...customChange(page?.customFieldsData ?? [], groupFields(customGroups), draft.custom),
  });

  const create = useMutation(orpc.pages.create.mutationOptions());
  const update = useMutation(orpc.pages.update.mutationOptions());

  const save = async (draft: PageDraft) => {
    if (page) {
      await update.mutateAsync({ id: page.id, ...fieldsOf(draft) });
      await queryClient.invalidateQueries({ queryKey: orpc.pages.key() });
      await queryClient.invalidateQueries({ queryKey: orpc.revisions.key() });

      return;
    }

    const created = await create.mutateAsync({ websiteId, ...fieldsOf(draft) });

    await queryClient.invalidateQueries({ queryKey: orpc.pages.key() });
    void navigate(websitePath(websiteId, `pages/detail/${created.id}`), { replace: true });
  };

  return {
    websiteId,
    website,
    page,
    loading: fieldGroups.loading || (Boolean(pageId) && loaded.isPending),
    notFound: Boolean(pageId) && loaded.isError,
    /** Where the form starts, and where Discard returns. */
    saved: pageValuesOf(page ? pageDraftOf(page) : emptyPage()),
    /** The field groups that show on the page. */
    customGroups,
    save,
  };
};

export type PageForm = ReturnType<typeof usePageForm>;
