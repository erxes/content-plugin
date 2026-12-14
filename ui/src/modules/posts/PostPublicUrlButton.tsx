import { IconExternalLink } from '@tabler/icons-react';
import { Button } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';

/** The published post on the website, in a new tab; nothing while it has no address there. */
export const PostPublicUrlButton = ({ url }: { url: string | null }) => {
  const t = useT();
  const label = t('Open on the website');

  if (!url) return null;

  return (
    <Button
      variant="outline"
      render={<a href={url} target="_blank" rel="noopener noreferrer" aria-label={label} />}
    >
      <IconExternalLink />
      {label}
    </Button>
  );
};
