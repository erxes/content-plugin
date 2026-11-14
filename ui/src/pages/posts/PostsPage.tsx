import { IconNews, IconPlus, IconTrash } from '@tabler/icons-react';
import { Button, Spinner } from 'erxes-ui';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ContentPage } from '../../components/ContentPage.tsx';
import { Pager } from '../../components/Pager.tsx';
import { EmptyState } from '../../components/States.tsx';
import { useAccess } from '../../lib/access.tsx';
import { useT } from '../../lib/i18n.ts';
import { useTerms } from '../../lib/terms.ts';
import { useWebsite, websitePath } from '../../lib/website.ts';
import { PostsTable } from './PostsTable.tsx';
import { PostsToolbar } from './PostsToolbar.tsx';
import { usePostActions } from './usePostActions.ts';
import { PER_PAGE, usePosts } from './usePosts.ts';

/** `cms/:websiteId/posts`: the website's posts, filtered and paged. */
export const PostsPage = () => {
  const t = useT();
  const navigate = useNavigate();
  const { can } = useAccess();
  const { websiteId, website } = useWebsite();
  const { types } = useTerms(websiteId);
  const { filters, query } = usePosts(websiteId);
  const [selected, setSelected] = useState<string[]>([]);
  const actions = usePostActions(websiteId);
  const posts = query.data?.posts ?? [];

  return (
    <ContentPage
      icon={IconNews}
      crumbs={[{ label: website?.name ?? 'Website', to: '/content/cms' }, { label: 'Posts' }]}
      actions={
        <>
          {selected.length > 0 && can('post.delete') && (
            <Button
              variant="destructive"
              onClick={() => actions.removeMany(selected, () => setSelected([]))}
            >
              <IconTrash />
              {t('Delete {{total}}', { total: selected.length })}
            </Button>
          )}
          {(can('post.publish') || can('post.submit')) && (
            <Button onClick={() => void navigate(websitePath(websiteId, 'posts/add'))}>
              <IconPlus />
              {t('New post')}
            </Button>
          )}
        </>
      }
      toolbar={
        <PostsToolbar
          website={website}
          filters={filters}
          language={query.data?.language ?? website?.language ?? ''}
        />
      }
    >
      {query.isPending && <Spinner className="m-6" />}
      {!query.isPending && !posts.length && (
        <EmptyState icon={IconNews} title={t('No posts found')} />
      )}
      {posts.length > 0 && (
        <PostsTable
          posts={posts}
          typeLabels={new Map(types.map((item) => [item.id, item.label]))}
          selected={selected}
          onSelect={setSelected}
          onOpen={(post) => void navigate(websitePath(websiteId, `posts/detail/${post.id}`))}
          actions={actions}
        />
      )}
      <Pager
        page={filters.values.page}
        perPage={PER_PAGE}
        total={query.data?.totalCount ?? 0}
        onPage={filters.setPage}
      />
    </ContentPage>
  );
};
