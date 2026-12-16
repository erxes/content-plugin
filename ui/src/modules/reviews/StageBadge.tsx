import { Badge } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';
import type { PostStage } from '~/lib/posts.ts';

type Variant = 'secondary' | 'success' | 'warning' | 'destructive' | 'info';

/** Each stage's name, as English source text, in the order a post moves through them. */
export const STAGE_TEXT: Record<PostStage, string> = {
  new: 'New',
  sent: 'Sent to editor',
  accepted: 'Accepted by editor',
  unpublished: 'Not published',
  scheduled: 'Scheduled',
  published: 'Published',
  archived: 'Archived',
  deleted: 'Deleted',
};

const VARIANTS: Record<PostStage, Variant> = {
  new: 'secondary',
  sent: 'info',
  accepted: 'info',
  unpublished: 'secondary',
  scheduled: 'info',
  published: 'success',
  archived: 'warning',
  deleted: 'destructive',
};

/** Where a post is in the newsroom: its stage, in a list's status column. */
export const StageBadge = ({ stage }: { stage: PostStage | null }) => {
  const t = useT();

  if (!stage) return null;

  return <Badge variant={VARIANTS[stage]}>{t(STAGE_TEXT[stage])}</Badge>;
};
