import {
  IconCalendar,
  IconCalendarPlus,
  IconEdit,
  IconLayoutList,
  IconWorld,
} from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { type TRecordSlotProps, useFormat, Button, RecordLink } from 'erxes-ui';
import { Link } from 'react-router-dom';
import {
  DetailForm,
  Field,
  Loaded,
  PanelTitle,
  Section,
  useResetKey,
} from '~/components/Panel.tsx';
import { useT } from '~/i18n/i18n.ts';
import type { Post } from '~/lib/posts.ts';
import { useTerms } from '~/lib/terms.ts';
import { websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { PostQuickEdit } from './PostQuickEdit.tsx';
import { PostAuthor } from '~/components/PostAuthor.tsx';
import { StatusBadge } from '~/components/StatusBadge.tsx';
import { WEBSITE_TYPE } from '~/lib/records.ts';

/** The post the panel shows; its slots share this one query. */
const usePost = (id: string) => useQuery(orpc.posts.get.queryOptions({ input: { id } }));

/** Where a post is written: its editor, a page of its website. */
export const editorPath = (post: Pick<Post, 'id' | 'websiteId'>) =>
  websitePath(post.websiteId, `posts/detail/${post.id}`);

export const PostTitle = ({ contentId }: TRecordSlotProps) => (
  <PanelTitle query={usePost(contentId)} title={({ post }) => post.title} />
);

/** Its status and who wrote it. */
export const PostSubtitle = ({ contentId }: TRecordSlotProps) => {
  const post = usePost(contentId).data?.post;

  return (
    post && (
      <>
        <StatusBadge status={post.status} />
        <PostAuthor post={post} />
      </>
    )
  );
};

/** The post's editor, where its body and everything else are written. */
export const PostActions = ({ contentId }: TRecordSlotProps) => {
  const t = useT();
  const post = usePost(contentId).data?.post;

  return (
    post && (
      <Button variant="ghost" render={<Link to={editorPath(post)} />}>
        <IconEdit />
        {t('Open editor')}
      </Button>
    )
  );
};

/** What quick edit doesn't change: the post's website, type and dates. */
const PostFacts = ({ post }: { post: Post }) => {
  const t = useT();
  const format = useFormat();
  const website = useQuery(orpc.websites.get.queryOptions({ input: { id: post.websiteId } }));
  const { types } = useTerms(post.websiteId);
  const type = types.find((item) => item.id === post.type);

  return (
    <Section title="Post">
      <Field label="Website" icon={IconWorld}>
        {website.data && (
          <RecordLink record={{ contentType: WEBSITE_TYPE, contentId: website.data.id }}>
            <span className="block truncate">{website.data.name}</span>
          </RecordLink>
        )}
      </Field>
      <Field label="Type" icon={IconLayoutList}>
        {type?.label ?? t('Post')}
      </Field>
      <Field label="Updated" icon={IconCalendar}>
        {format.dateTime(post.updatedAt)}
      </Field>
      <Field label="Created" icon={IconCalendarPlus}>
        {format.dateTime(post.createdAt)}
      </Field>
    </Section>
  );
};

const PostFields = ({ post }: { post: Post }) => {
  const reset = useResetKey(post.updatedAt);

  return (
    <>
      <DetailForm>
        <PostQuickEdit key={reset.key} post={post} onCancel={reset.reset} />
      </DetailForm>
      <PostFacts post={post} />
    </>
  );
};

/** The Detail tab: quick edit of the post's title, status, listing and author, then its facts. */
export const PostDetail = ({ contentId }: TRecordSlotProps) => (
  <Loaded query={usePost(contentId)}>{({ post }) => <PostFields post={post} />}</Loaded>
);
