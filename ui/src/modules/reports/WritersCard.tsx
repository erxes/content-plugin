import { IconChartBar } from '@tabler/icons-react';
import { Table, useFormat } from 'erxes-ui';
import { Link } from 'react-router-dom';
import { PostAuthor } from '~/components/PostAuthor.tsx';
import { useT } from '~/i18n/i18n.ts';
import { websitePath } from '~/lib/website.ts';
import { CardEmpty, DashboardCard } from '@/overview/DashboardCard.tsx';
import { Figure, ReportTable } from './ReportCards.tsx';
import type { Reports } from './reportSheets.ts';

/**
 * Each writer's posts written, going live and open, views, views per post and words in the
 * period, with their most read post; a member's name opens their own report.
 */
export const WritersCard = ({
  websiteId,
  writers,
}: {
  websiteId: string;
  writers: Reports['writers'];
}) => {
  const t = useT();
  const format = useFormat();

  return (
    <DashboardCard title={t('Writer leaderboard')}>
      {writers.length ? (
        <div className="overflow-x-auto">
          <ReportTable
            columns={[
              t('Writer'),
              t('Written'),
              t('Published'),
              t('Drafts'),
              t('Views'),
              t('Per post'),
              t('Average words'),
            ]}
          >
            {writers.map((writer) => (
              <Table.Row
                key={`${writer.authorKind}:${writer.authorId ?? ''}:${writer.authorName ?? ''}`}
              >
                <Table.Cell className="h-auto whitespace-normal">
                  <div className="flex min-w-0 flex-col items-start gap-1">
                    <div className="flex items-center gap-2">
                      <PostAuthor post={writer} />
                      {writer.authorKind === 'member' && writer.authorId && (
                        <Link
                          to={websitePath(websiteId, `reports/writers/${writer.authorId}`)}
                          className="flex items-center gap-1 text-xs text-primary hover:underline"
                        >
                          <IconChartBar className="size-3.5" aria-hidden />
                          {t('Open report')}
                        </Link>
                      )}
                    </div>
                    {writer.topPost && (
                      <Link
                        to={websitePath(websiteId, `posts/detail/${writer.topPost.id}`)}
                        className="truncate text-xs text-muted-foreground hover:underline"
                      >
                        {t('Most read: {{title}}', {
                          title: writer.topPost.title || t('Untitled'),
                        })}
                      </Link>
                    )}
                  </div>
                </Table.Cell>
                <Figure value={writer.created} />
                <Figure value={writer.published} />
                <Figure value={writer.drafts} />
                <Figure value={writer.views} />
                <Figure
                  value={writer.published ? Math.round(writer.views / writer.published) : 0}
                />
                <Table.Cell className="text-right">
                  <span className="tabular-nums">{format.number(writer.averageWords)}</span>
                </Table.Cell>
              </Table.Row>
            ))}
          </ReportTable>
        </div>
      ) : (
        <CardEmpty>{t('No posts in this period.')}</CardEmpty>
      )}
    </DashboardCard>
  );
};
