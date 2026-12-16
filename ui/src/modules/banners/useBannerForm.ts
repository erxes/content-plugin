import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { type BannerDraft, bannerFieldsOf, bannerValuesOf, emptyBanner } from './bannerDraft.ts';

/** Loads a banner (or starts one) and saves it; a new one moves to its own address. */
export const useBannerForm = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { bannerId } = useParams<{ bannerId: string }>();
  const { websiteId, website } = useWebsite();

  const loaded = useQuery({
    ...orpc.banners.get.queryOptions({ input: { id: bannerId ?? '' } }),
    enabled: Boolean(bannerId),
  });

  const placements = useQuery(orpc.bannerPlacements.list.queryOptions({ input: { websiteId } }));

  const banner = loaded.data;

  const create = useMutation(orpc.banners.create.mutationOptions());
  const update = useMutation(orpc.banners.update.mutationOptions());

  const save = async (draft: BannerDraft) => {
    if (banner) {
      await update.mutateAsync({ id: banner.id, ...bannerFieldsOf(draft) });
      await queryClient.invalidateQueries({ queryKey: orpc.banners.key() });

      return;
    }

    const created = await create.mutateAsync({ websiteId, ...bannerFieldsOf(draft) });

    await queryClient.invalidateQueries({ queryKey: orpc.banners.key() });
    void navigate(websitePath(websiteId, `banners/detail/${created.id}`), { replace: true });
  };

  return {
    websiteId,
    website,
    banner,
    placements: placements.data ?? [],
    loading: placements.isPending || (Boolean(bannerId) && loaded.isPending),
    notFound: Boolean(bannerId) && loaded.isError,
    /** Where the form starts, and where Discard returns. */
    saved: banner ? bannerValuesOf(banner) : emptyBanner(),
    save,
  };
};

export type BannerForm = ReturnType<typeof useBannerForm>;
