import { Badge } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';

/** Beside a draft's status in a list: it waits for an editor, or an editor sent it back. */
export const ReviewBadge = ({
  post,
}: {
  post: { status: string; reviewRequestedAt: unknown; reviewNote: string };
}) => {
  const t = useT();

  if (post.reviewRequestedAt) return <Badge variant="info">{t('In review')}</Badge>;

  if (post.status === 'draft' && post.reviewNote) {
    return <Badge variant="warning">{t('Sent back')}</Badge>;
  }

  return null;
};
