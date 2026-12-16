import {
  IconCalendar,
  IconCalendarPlus,
  IconEdit,
  IconLayoutList,
  IconWorld,
} from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { type TRecordSlotProps, useFormat } from 'erxes-ui';
import { useNavigate } from 'react-router-dom';
import { MoreMenu } from '~/components/list/RowMenu.tsx';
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
        <span className="truncate">{website.data?.name}</span>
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
