import { IconNews } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { RecordPage, Spinner } from 'erxes-ui';
import { Navigate, useParams } from 'react-router-dom';
import { EmptyState } from '~/components/States.tsx';
import { useT } from '~/i18n/i18n.ts';
import { RECORD_KINDS } from '~/lib/records.ts';
import { orpc } from '~/orpc.ts';
import { editorPath } from '@/posts/PostPanel.tsx';

const isKind = (kind: string | undefined): kind is keyof typeof RECORD_KINDS =>
  kind !== undefined && Object.hasOwn(RECORD_KINDS, kind);

/** `record/:kind/:id`: a record's panel at full size, where its expand button leads. */
export const RecordRoute = () => {
  const { kind, id = '' } = useParams<{ kind: string; id: string }>();

  if (!isKind(kind)) return <Navigate to="/content/cms" replace />;

  return <RecordPage contentType={RECORD_KINDS[kind]} contentId={id} />;
};

/** `post/:id`: where a post's panel expands to, its editor on its website's pages. */
export const PostRoute = () => {
  const t = useT();
  const { id = '' } = useParams<{ id: string }>();
  const post = useQuery(orpc.posts.get.queryOptions({ input: { id } }));

  if (post.isPending) return <Spinner className="m-6" />;

  if (post.isError) {
    return (
      <EmptyState
        icon={IconNews}
        title={t('This post was not found')}
        description={post.error.message}
      />
    );
  }

  return <Navigate to={editorPath(post.data.post)} replace />;
};
