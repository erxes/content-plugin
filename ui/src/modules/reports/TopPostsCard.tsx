import { Table } from 'erxes-ui';
import { Link } from 'react-router-dom';
import { PostAuthor } from '~/components/PostAuthor.tsx';
import { useT } from '~/i18n/i18n.ts';
import { websitePath } from '~/lib/website.ts';
import { CardEmpty, DashboardCard } from '@/overview/DashboardCard.tsx';
import { Sparkline } from './charts.tsx';
import { Figure } from './ReportCards.tsx';
import type { Reports } from './reportSheets.ts';

/** The period's most read posts, with who wrote each and its views over the last two weeks. */
export const TopPostsCard = ({
  websiteId,
  posts,
  showAuthor = true,
}: {
  websiteId: string;
  posts: Reports['topPosts'];
  showAuthor?: boolean;
}) => {
  const t = useT();

  return (
    <DashboardCard title={t('Most viewed posts')}>
      {posts.length ? (
        <div className="overflow-x-auto">
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.Head className="w-8">#</Table.Head>
                <Table.Head className="min-w-48">{t('Post')}</Table.Head>
                {showAuthor && <Table.Head className="min-w-32">{t('Writer')}</Table.Head>}
                <Table.Head className="w-24 text-right">{t('Views')}</Table.Head>
                <Table.Head className="w-28">{t('Last 14 days')}</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {posts.map((post, index) => (
                <Table.Row key={post.id}>
                  <Table.Cell>
                    <span className="text-muted-foreground tabular-nums">{index + 1}</span>
                  </Table.Cell>
                  <Table.Cell className="max-w-0">
                    <Link
                      to={websitePath(websiteId, `posts/detail/${post.id}`)}
                      className="block truncate hover:underline"
                    >
                      {post.title || t('Untitled')}
                    </Link>
                  </Table.Cell>
                  {showAuthor && (
                    <Table.Cell>
                      <PostAuthor post={post} />
                    </Table.Cell>
                  )}
                  <Figure value={post.views} />
                  <Table.Cell>
                    <Sparkline values={post.trend} />
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        </div>
      ) : (
        <CardEmpty>{t('No views in this period.')}</CardEmpty>
      )}
    </DashboardCard>
  );
};
