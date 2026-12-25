import { useInfiniteQuery } from '@tanstack/react-query';
import { IconX } from '@tabler/icons-react';
import { Button, cn, Spinner, useFormat, useLoadOnScroll } from 'erxes-ui';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { nextPage } from '~/components/list/ListTable.tsx';
import { PostAuthor } from '~/components/PostAuthor.tsx';
import { StatusBadge } from '~/components/StatusBadge.tsx';
import { useT } from '~/i18n/i18n.ts';
import type { Inputs, Outputs } from '~/lib/types.ts';
import { websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { CardEmpty } from './DashboardCard.tsx';
import type { RangeInput, ReportSource } from './PeriodCard.tsx';

type Post = Outputs['reports']['posts']['list']['items'][number];

/** The part of a chart that was clicked, as the API takes it. */
export type ChartPart = Pick<
  Inputs['reports']['posts']['list'],
  'by' | 'bar' | 'bucket' | 'weekday' | 'hour'
>;

/** Posts each page of the list loads. */
const PER_PAGE = 20;

/** A post a chart counts: its title opens it, with who wrote it, and its views or its time. */
const Row = ({
  websiteId,
  post,
  by,
  showAuthor,
}: {
  websiteId: string;
  post: Post;
  by: ChartPart['by'];
  showAuthor: boolean;
}) => {
  const t = useT();
  const format = useFormat();
  const at = by === 'created' ? post.createdAt : post.publishedAt;

  return (
    <li className="flex items-center gap-3 px-4 py-2 text-sm">
      <Link
        to={websitePath(websiteId, `posts/detail/${post.id}`)}
        className="min-w-0 flex-1 truncate hover:underline"
        title={post.title}
      >
        {post.title || t('Untitled')}
      </Link>
      {by === 'created' && <StatusBadge status={post.status} />}
      {showAuthor && (
        <span className="hidden max-w-40 min-w-0 shrink-0 sm:flex">
          <PostAuthor post={post} />
        </span>
      )}
      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
        {by === 'viewed'
          ? t('{{views}} views', { views: format.number(post.views) })
          : at && format.dateTime(at)}
      </span>
    </li>
  );
};

/**
 * The posts behind the part of a chart that was clicked, under the chart: how many there are,
 * then each, loading more as the list scrolls.
 */
export const ChartPosts = ({
  source: { websiteId, authorId, categoryId },
  input,
  part,
  title,
  actions,
  onClose,
}: {
  source: ReportSource;
  /** The card's days. */
  input: RangeInput;
  part: ChartPart;
  /** What was clicked, already translated: its day or its hour. */
  title: string;
  /** Beside the title: what else the same part counts. */
  actions?: ReactNode;
  /** Without it, the list stays open. */
  onClose?: () => void;
}) => {
  const t = useT();
  const format = useFormat();

  const query = useInfiniteQuery(
    orpc.reports.posts.list.infiniteOptions({
      input: (page: number) => ({
        websiteId,
        authorId,
        categoryId,
        ...input,
        ...part,
        page,
        perPage: PER_PAGE,
      }),
      initialPageParam: 1,
      getNextPageParam: nextPage(PER_PAGE),
    }),
  );

  const more = useLoadOnScroll(query);
  const posts = query.data?.pages.flatMap((page) => page.items) ?? [];
  const total = query.data?.pages[0]?.totalCount;

  return (
    <section aria-label={title} className={cn('flex min-h-0 flex-col', onClose && 'border-t')}>
      <header className="flex flex-wrap items-center gap-2 px-4 py-2">
        <h3 className="text-sm font-medium">{title}</h3>
        {total !== undefined && (
          <span className="text-xs text-muted-foreground tabular-nums">
            {t('{{posts}} posts', { posts: format.number(total) })}
          </span>
        )}
        <div className="ml-auto flex items-center gap-1">
          {actions}
          {onClose && (
            <Button variant="ghost" size="icon" aria-label={t('Close')} onClick={onClose}>
              <IconX />
            </Button>
          )}
        </div>
      </header>
      {query.isPending && <Spinner className="m-4" />}
      {query.error && (
        <p role="alert" className="px-4 pb-4 text-sm text-destructive-text">
          {query.error.message}
        </p>
      )}
      {total === 0 && <CardEmpty>{t('No posts here.')}</CardEmpty>}
      {posts.length > 0 && (
        <div className="max-h-72 min-h-0 overflow-y-auto border-t">
          <ul className="divide-y">
            {posts.map((post) => (
              <Row
                key={post.id}
                websiteId={websiteId}
                post={post}
                by={part.by}
                showAuthor={!authorId}
              />
            ))}
          </ul>
          <div ref={more} />
          {query.isFetchingNextPage && <Spinner className="m-4" />}
        </div>
      )}
    </section>
  );
};
