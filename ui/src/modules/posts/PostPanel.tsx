import {
  IconCalendar,
  IconCalendarCheck,
  IconCalendarPlus,
  IconCircleDashed,
  IconEdit,
  IconLayoutList,
  IconLetterCase,
  IconUser,
  IconWorld,
} from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { type TRecordSlotProps, useFormat } from 'erxes-ui';
import { useNavigate } from 'react-router-dom';
import { MoreMenu } from '~/components/list/RowMenu.tsx';
import { Field, Loaded, PanelTitle, Section } from '~/components/Panel.tsx';
import { PostAuthor } from '~/components/PostAuthor.tsx';
import { StatusBadge } from '~/components/StatusBadge.tsx';
import { useT } from '~/i18n/i18n.ts';
import type { Post } from '~/lib/posts.ts';
import { useTerms } from '~/lib/terms.ts';
import { websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';

/** The post the panel shows; its slots share this one query. */
const usePost = (id: string) => useQuery(orpc.posts.get.queryOptions({ input: { id } }));

/** Where a post is written: its editor, a page of its website. */
export const editorPath = (post: Pick<Post, 'id' | 'websiteId'>) =>
  websitePath(post.websiteId, `posts/detail/${post.id}`);

export const PostTitle = ({ contentId }: TRecordSlotProps) => (
  <PanelTitle query={usePost(contentId)} title={({ post }) => post.title} />
);

/** The header's menu: the post's editor, where its body and everything else are written. */
export const PostActions = ({ contentId }: TRecordSlotProps) => {
  const navigate = useNavigate();
  const post = usePost(contentId).data?.post;

  if (!post) return null;

  return (
    <MoreMenu
      ghost
      actions={[
        { label: 'Open editor', icon: IconEdit, onClick: () => void navigate(editorPath(post)) },
      ]}
    />
  );
};

const PostFields = ({ post }: { post: Post }) => {
  const t = useT();
  const format = useFormat();
  const website = useQuery(orpc.websites.get.queryOptions({ input: { id: post.websiteId } }));
  const { types } = useTerms(post.websiteId);
  const type = types.find((item) => item.id === post.type);

  return (
    <Section title="Post">
      <Field label="Title" icon={IconLetterCase}>
        <span className="truncate">{post.title || t('Untitled')}</span>
      </Field>
      <Field label="Status" icon={IconCircleDashed}>
        <StatusBadge status={post.status} />
      </Field>
      <Field label="Website" icon={IconWorld}>
        <span className="truncate">{website.data?.name}</span>
      </Field>
      <Field label="Type" icon={IconLayoutList}>
        {type?.label ?? t('Post')}
      </Field>
      <Field label="Author" icon={IconUser}>
        <PostAuthor post={post} />
      </Field>
      <Field label="Published" icon={IconCalendarCheck}>
        {post.publishedAt ? format.dateTime(post.publishedAt) : ''}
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

/** The Detail tab: what the post is and who wrote it; its editor changes it. */
export const PostDetail = ({ contentId }: TRecordSlotProps) => (
  <Loaded query={usePost(contentId)}>{({ post }) => <PostFields post={post} />}</Loaded>
);
