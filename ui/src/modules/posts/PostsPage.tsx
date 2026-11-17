import { IconArchive, IconNews, IconPlus, IconSend, IconTrash } from '@tabler/icons-react';
import { Button } from 'erxes-ui';
import { Link, useNavigate } from 'react-router-dom';
import { ContentPage } from '~/components/ContentPage.tsx';
import { ListBar } from '~/components/list/ListBar.tsx';
import { RecordList, useSelectedRows } from '~/components/list/RecordList.tsx';
import { type BulkAction, SelectionBar } from '~/components/list/SelectionBar.tsx';
import { useAccess } from '~/lib/access.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useTerms } from '~/lib/terms.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { type PostRow, usePostColumns } from './postColumns.tsx';
import { usePostFields } from './postFields.ts';
import { usePostActions } from './usePostActions.ts';
import { usePosts } from './usePosts.ts';

const PostsSelectionBar = ({
  posts,
  actions,
}: {
  posts: PostRow[];
  actions: ReturnType<typeof usePostActions>;
}) => {
  const { can } = useAccess();
  const ids = useSelectedRows(posts).map((post) => post.id);
  const bulk: (BulkAction | false)[] = [
    can('post.approve') && {
      label: 'Publish',
      icon: IconSend,
      run: (selected) => actions.setStatus(selected, 'published'),
    },
    can('post.approve') && {
      label: 'Archive',
      icon: IconArchive,
      run: (selected) => actions.setStatus(selected, 'archived'),
    },
    can('post.delete') && {
      label: 'Delete',
      icon: IconTrash,
      run: actions.removeMany,
      destructive: true,
    },
  ];

  return <SelectionBar ids={ids} actions={bulk.filter((action) => action !== false)} />;
};

/** `cms/:websiteId/posts`: the website's posts under the filter bar. */
export const PostsPage = () => {
  const t = useT();
  const { can } = useAccess();
  const { websiteId, website } = useWebsite();
  const { types } = useTerms(websiteId);
  const list = usePosts(websiteId);
  const actions = usePostActions(websiteId);
  const columns = usePostColumns(actions, new Map(types.map((item) => [item.id, item.label])));
  const navigate = useNavigate();
  const canWrite = can('post.publish') || can('post.submit');

  return (
    <ContentPage
      icon={IconNews}
      crumbs={[{ label: website?.name ?? 'Website', to: '/content/cms' }, { label: 'Posts' }]}
      actions={
        canWrite && (
          <Button render={<Link to={websitePath(websiteId, 'posts/add')} />}>
            <IconPlus />
            {t('New post')}
          </Button>
        )
      }
      filters={
        <ListBar
          id="posts"
          allLabel="All posts"
          fields={usePostFields(website)}
          total={list.total}
          capped={list.capped}
        />
      }
    >
      <RecordList
        tableId="posts"
        columns={columns}
        rows={list.posts}
        loading={list.loading}
        error={list.error}
        hasNextPage={list.hasNextPage}
        onFetchMore={list.fetchMore}
        stickyColumns={['checkbox', 'more', 'title']}
        filtered={list.filtered}
        empty={{
          icon: IconNews,
          title: 'No posts yet',
          description: 'Posts are the articles and news the website shows.',
          action: canWrite && {
            label: 'New post',
            icon: IconPlus,
            onClick: () => void navigate(websitePath(websiteId, 'posts/add')),
          },
        }}
      >
        <PostsSelectionBar posts={list.posts} actions={actions} />
      </RecordList>
    </ContentPage>
  );
};
