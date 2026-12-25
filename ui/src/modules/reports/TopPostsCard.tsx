import { Table } from 'erxes-ui';
import { Link } from 'react-router-dom';
import { PostAuthor } from '~/components/PostAuthor.tsx';
import { useT } from '~/i18n/i18n.ts';
import { websitePath } from '~/lib/website.ts';
import { CardEmpty } from './DashboardCard.tsx';
import { PeriodCard, type ReportSource } from './PeriodCard.tsx';
import { Sparkline } from './charts.tsx';
import { Figure } from './ReportCards.tsx';
import { type Reports, topPostsSheet } from './reportSheets.ts';
import { cardBook, membersOf } from './workbooks.ts';

const TopPosts = ({
  websiteId,
  posts,
  showAuthor,
}: {
  websiteId: string;
  posts: Reports['topPosts'];
  showAuthor: boolean;
}) => {
  const t = useT();

  if (!posts.length) return <CardEmpty>{t('No views in this period.')}</CardEmpty>;

  return (
    <div className="overflow-x-auto">
      <Table>
        <Table.Header>
          <Table.Row>
            <Table.Head className="w-8">#</Table.Head>
            <Table.Head className="min-w-48">{t('Post')}</Table.Head>
            {showAuthor && <Table.Head className="min-w-32">{t('Writer')}</Table.Head>}
            <Table.Head className="w-24 text-right">{t('Views')}</Table.Head>
            <Table.Head className="w-28">{t('By day')}</Table.Head>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {posts.map((post, index) => (
            <Table.Row key={post.id}>
              <Table.Cell>
                <span className="block px-2 text-muted-foreground tabular-nums">{index + 1}</span>
              </Table.Cell>
              <Table.Cell className="max-w-0">
                <Link
                  to={websitePath(websiteId, `posts/detail/${post.id}`)}
                  className="block truncate px-2 hover:underline"
                >
                  {post.title || t('Untitled')}
                </Link>
              </Table.Cell>
              {showAuthor && (
                <Table.Cell>
                  <div className="flex px-2">
                    <PostAuthor post={post} />
                  </div>
                </Table.Cell>
              )}
              <Figure value={post.views} />
              <Table.Cell>
                <div className="px-2">
                  <Sparkline values={post.trend} />
                </div>
              </Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table>
    </div>
  );
};

/** The most read posts of the card's days, with who wrote each and its views day by day over the period. */
export const TopPostsCard = ({
  source,
  showAuthor = true,
}: {
  source: ReportSource;
  showAuthor?: boolean;
}) => {
  const t = useT();

  return (
    <PeriodCard
      card="top"
      title={t('Most viewed posts')}
      source={source}
      countsViews
      exportAs={({ data: { topPosts } }) =>
        cardBook((text) => topPostsSheet(topPosts, text, { showAuthor }), membersOf(topPosts))
      }
    >
      {({ data: { topPosts } }) => (
        <TopPosts websiteId={source.websiteId} posts={topPosts} showAuthor={showAuthor} />
      )}
    </PeriodCard>
  );
};
