import { memberQueries } from '@erxes/core-contract/client';
import { Badge, memberName, useMembersById } from 'erxes-ui';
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

/** The stages that name their editor, once the post has one. */
const WITH_EDITOR: Partial<Record<PostStage, string>> = {
  sent: 'Sent to {{name}}',
  accepted: 'Accepted by {{name}}',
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

/** The stages of a post not yet live, which a company's website, with no review step, calls Draft. */
const DRAFT_STAGES = new Set<PostStage>(['new', 'sent', 'accepted', 'unpublished']);

/**
 * Where a post is in the newsroom, in a list's status column: its stage, and the editor it was
 * sent to or who accepted it. Outside a newsroom, a post not yet live is a draft.
 */
export const StageBadge = ({
  stage,
  reviewerId,
  newsroom = true,
}: {
  stage: PostStage | null;
  reviewerId?: string | null;
  newsroom?: boolean;
}) => {
  const t = useT();
  const editor = useMembersById([reviewerId ?? null], memberQueries).get(reviewerId ?? '');

  if (!stage) return null;

  if (!newsroom && DRAFT_STAGES.has(stage)) return <Badge variant="secondary">{t('Draft')}</Badge>;

  const named = WITH_EDITOR[stage];
  const text = named && editor ? t(named, { name: memberName(editor) }) : t(STAGE_TEXT[stage]);

  return (
    <Badge variant={VARIANTS[stage]} title={text}>
      {text}
    </Badge>
  );
};
