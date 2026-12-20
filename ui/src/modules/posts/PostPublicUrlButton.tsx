import { IconExternalLink } from '@tabler/icons-react';
import { Button } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';
import { useErrorToast } from '~/lib/errors.ts';
import { openTab } from '~/lib/openTab.ts';
import { useWebsite } from '~/lib/website.ts';
import { client } from '~/orpc.ts';

/**
 * The published post on the website, in a new tab; nothing while it has no address there. With a
 * preview page the tab goes through it, so the site learns who opened it and shows their Edit
 * links; without one it opens the post's address.
 */
export const PostPublicUrlButton = ({ url, postId }: { url: string | null; postId?: string }) => {
  const t = useT();
  const onError = useErrorToast();
  const { website } = useWebsite();
  const label = t('Open on the website');

  if (!url) return null;

  if (!postId || !website?.previewUrl) {
    return (
      <Button
        variant="outline"
        render={<a href={url} target="_blank" rel="noopener noreferrer" aria-label={label} />}
      >
        <IconExternalLink />
        {label}
      </Button>
    );
  }

  return (
    <Button
      type="button"
      variant="outline"
      onClick={() => {
        openTab(async () => (await client.previews.open({ id: postId })).url ?? url).catch(onError);
      }}
    >
      <IconExternalLink />
      {label}
    </Button>
  );
};
