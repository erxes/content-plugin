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
 * links; without one it opens the post's address. `compact` is the icon alone, for a list row.
 */
export const PostPublicUrlButton = ({
  url,
  postId,
  language,
  compact = false,
}: {
  url: string | null;
  postId?: string;
  /** The language shown, for the post's address in it. */
  language?: string;
  compact?: boolean;
}) => {
  const t = useT();
  const onError = useErrorToast();
  const { website } = useWebsite();
  const label = t('Open on the website');

  if (!url) return null;

  const look = compact
    ? ({ variant: 'ghost', size: 'icon', title: label, 'aria-label': label } as const)
    : ({ variant: 'outline' } as const);

  const content = (
    <>
      <IconExternalLink />
      {!compact && label}
    </>
  );

  if (!postId || !website?.previewUrl) {
    return (
      <Button
        {...look}
        render={<a href={url} target="_blank" rel="noopener noreferrer" aria-label={label} />}
      >
        {content}
      </Button>
    );
  }

  return (
    <Button
      {...look}
      type="button"
      onClick={() => {
        openTab(
          async () => (await client.previews.open({ id: postId, language })).url ?? url,
        ).catch(onError);
      }}
    >
      {content}
    </Button>
  );
};
