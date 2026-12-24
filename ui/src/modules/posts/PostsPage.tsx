import {
  IconArchive,
  IconCategory,
  IconNews,
  IconPlus,
  IconSend,
  IconTags,
  IconTrash,
} from '@tabler/icons-react';
import { Button } from 'erxes-ui';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ContentPage } from '~/components/ContentPage.tsx';
import { BulkTermPicker, sharedIds, termChange } from '~/components/list/BulkTermPicker.tsx';
import { ListBar } from '~/components/list/ListBar.tsx';
import { ListTable, useSelectedRows } from '~/components/list/ListTable.tsx';
import { type BulkAction, SelectionBar } from '~/components/list/SelectionBar.tsx';
import { useAccess } from '~/lib/access.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useTerms } from '~/lib/terms.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { type PostRow, usePostColumns } from './postColumns.tsx';
import { usePostFields } from './postFields.ts';
import { usePostActions } from './usePostActions.ts';
import { useListType } from './usePostLists.ts';
import { usePostSort } from './postSort.ts';
import { usePosts } from './usePosts.ts';

const PostsSelectionBar = ({
  websiteId,
  posts,
  actions,
}: {
  websiteId: string;
  posts: PostRow[];
  actions: ReturnType<typeof usePostActions>;
}) => {
  const { can } = useAccess();
  const rows = useSelectedRows(posts);
  const ids = rows.map((post) => post.id);
  const canEdit = can('post.edit') || can('post.approve');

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
      label: 'Move to trash',
      icon: IconTrash,
      run: actions.trashMany,
      destructive: true,
    },
  ];

  return (
    <SelectionBar ids={ids} actions={bulk.filter((action) => action !== false)}>
      {canEdit && (
        <>
          <BulkTermPicker
            websiteId={websiteId}
            kind="category"
            icon={IconCategory}
            label="Categories"
            value={sharedIds(rows.map((post) => post.categoryIds))}
            multiple
            onChange={(next, before) => {
              const { add, remove } = termChange(before, next);

              actions.changeTerms({ ids, addCategoryIds: add, removeCategoryIds: remove });
            }}
          />
          <BulkTermPicker
            websiteId={websiteId}
            kind="tag"
            icon={IconTags}
            label="Tags"
            value={sharedIds(rows.map((post) => post.tagIds))}
            multiple
            onChange={(next, before) => {
              const { add, remove } = termChange(before, next);

              actions.changeTerms({ ids, addTagIds: add, removeTagIds: remove });
            }}
          />
        </>
      )}
    </SelectionBar>
  );
};

/** The list's name and what it shows when empty: the review queue, a post type's or all posts. */
const listTextOf = (review: boolean, type: { label: string; pluralLabel: string } | undefined) => {
  if (review) {
    return {
      name: 'For review',
      emptyTitle: 'Nothing waits for review',
      emptyText:
        'Drafts writers send for review show here until an editor publishes or sends them back.',
    };
  }

  return {
    name: type ? type.pluralLabel || type.label : 'Posts',
    emptyTitle: 'No posts yet',
    emptyText: 'Posts are the articles and news the website shows.',
  };
};

/** The list's add button: a new post, or one of the list's own type, which it starts as. */
const newPostLink = (
  t: ReturnType<typeof useT>,
  websiteId: string,
  listType: ReturnType<typeof useListType>,
) => ({
  newLabel: listType.type ? t('New {{name}}', { name: listType.type.label }) : t('New post'),
  addPath: websitePath(websiteId, `posts/add${listType.code ? `?type=${listType.code}` : ''}`),
});

/** The filter's fields: in a type's own list the type is the list, and in review every post is a draft. */
const listFieldsOf = <F extends { path: string }>(
  fields: F[],
  typeCode: unknown,
  review: boolean,
) =>
  fields.filter(
    (field) =>
      !(typeCode && field.path === 'subject.type') && !(review && field.path === 'subject.status'),
  );

/**
 * `cms/:websiteId/posts`: the website's posts under the filter bar. `types/:typeCode` is one
 * post type's own list: its posts only, named by the type, and new posts start as that type.
 * `review` is the drafts writers sent for review, which editors publish or send back.
 */
export const PostsPage = ({ review = false }: { review?: boolean }) => {
  const t = useT();
  const { can } = useAccess();
  const { websiteId, website } = useWebsite();
  const { categories } = useTerms(websiteId);
  const listType = useListType(websiteId);
  const allFields = usePostFields(websiteId, website);

  const order = usePostSort(!review);

  const list = usePosts(websiteId, {
    type: listType.code,
    inReview: review || undefined,
    paging: website?.postListPaging,
    pageSize: website?.postListPerPage,
    sort: order.sort,
  });

  const actions = usePostActions(websiteId);

  const fields = listFieldsOf(allFields, listType.code, review);

  const text = listTextOf(review, listType.type);

  const { newLabel, addPath } = newPostLink(t, websiteId, listType);

  const { columns, rowMenu } = usePostColumns(
    actions,
    new Map(categories.map((item) => [item.id, item.name])),
    { language: list.language, website },
  );

  const navigate = useNavigate();
  const canWrite = !review && (can('post.publish') || can('post.submit'));

  if (listType.missing) return <Navigate to={websitePath(websiteId, 'posts')} replace />;

  return (
    <ContentPage
      icon={IconNews}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: text.name },
      ]}
      actions={
        canWrite && (
          <Button render={<Link to={addPath} />}>
            <IconPlus />
            {newLabel}
          </Button>
        )
      }
      filters={
        <ListBar
          id="posts"
          allLabel={listType.type || review ? text.name : 'All posts'}
          fields={fields}
          total={list.total}
          language={{ website, shown: list.language }}
        />
      }
    >
      <ListTable
        tableId="posts"
        columns={columns}
        rowMenu={rowMenu}
        rows={list.posts}
        loading={list.loading}
        error={list.error}
        hasNextPage={list.hasNextPage}
        onFetchMore={list.fetchMore}
        pager={list.pager && { ...list.pager, total: list.total ?? 0 }}
        sorting={order.sorting}
        stickyColumns={['checkbox', 'more', 'open', 'title']}
        empty={{
          icon: IconNews,
          title: text.emptyTitle,
          description: text.emptyText,
          action: canWrite && {
            label: newLabel,
            icon: IconPlus,
            onClick: () => void navigate(addPath),
          },
        }}
      >
        <PostsSelectionBar websiteId={websiteId} posts={list.posts} actions={actions} />
      </ListTable>
    </ContentPage>
  );
};

/** `cms/:websiteId/review`: the drafts waiting for an editor. */
export const ReviewPostsPage = () => <PostsPage review />;
