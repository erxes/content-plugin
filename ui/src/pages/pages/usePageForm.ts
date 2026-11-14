import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from 'erxes-ui';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useErrorToast } from '../../lib/errors.ts';
import { useT } from '../../lib/i18n.ts';
import { emptyPage, type PageDraft, pageDraftOf, pageFieldsOf } from '../../lib/pages.ts';
import { descendantsOf, flattenTree } from '../../lib/tree.ts';
import { useWebsite, websitePath } from '../../lib/website.ts';
import { orpc } from '../../orpc.ts';

export const NO_PARENT = 'none';

/** Loads a page (or starts one), the parents it may take, and saves it. */
export const usePageForm = () => {
  const t = useT();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const onError = useErrorToast();
  const { pageId } = useParams<{ pageId: string }>();
  const { websiteId, website } = useWebsite();
  const loaded = useQuery({
    ...orpc.pages.get.queryOptions({ input: { id: pageId ?? '' } }),
    enabled: Boolean(pageId),
  });
  const all = useQuery(orpc.pages.list.queryOptions({ input: { websiteId, perPage: 200 } }));
  const [edited, setEdited] = useState<PageDraft>();
  const page = loaded.data?.page;
  const draft = edited ?? (page ? pageDraftOf(page) : emptyPage());
  const done = async () => {
    setEdited(undefined);
    await queryClient.invalidateQueries({ queryKey: orpc.pages.key() });
    toast({ title: t('Saved') });
  };
  const create = useMutation(
    orpc.pages.create.mutationOptions({
      onError,
      onSuccess: async (created) => {
        await done();
        void navigate(websitePath(websiteId, `pages/detail/${created.id}`), { replace: true });
      },
    }),
  );
  const update = useMutation(orpc.pages.update.mutationOptions({ onError, onSuccess: done }));
  const rows = all.data?.pages ?? [];
  const excluded = page ? descendantsOf(rows, page.id) : new Set<string>();

  return {
    websiteId,
    website,
    page,
    loading: Boolean(pageId) && loaded.isPending,
    notFound: Boolean(pageId) && loaded.isError,
    draft,
    setDraft: setEdited,
    parents: [
      { value: NO_PARENT, label: 'No parent' },
      ...flattenTree(rows)
        .filter((row) => !excluded.has(row.id))
        .map((row) => ({ value: row.id, label: `${'— '.repeat(row.depth)}${row.name}` })),
    ],
    save: () =>
      page
        ? update.mutate({ id: page.id, ...pageFieldsOf(draft) })
        : create.mutate({ websiteId, ...pageFieldsOf(draft) }),
    saving: create.isPending || update.isPending,
  };
};
