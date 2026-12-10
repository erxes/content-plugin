import { Table, useFormat } from 'erxes-ui';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { PostAuthor } from '~/components/PostAuthor.tsx';
import { useT } from '~/i18n/i18n.ts';
import { websitePath } from '~/lib/website.ts';
import { CardEmpty, DashboardCard } from '@/overview/DashboardCard.tsx';
import { GAP_LABELS, GAPS, lacks, type Reports } from './reportSheets.ts';

/**
 * A report's table: the name column, then the figures, right aligned. On a phone the figures
 * narrow and the name keeps room to read; past that the table scrolls sideways.
 */
const ReportTable = ({ columns, children }: { columns: string[]; children: ReactNode }) => (
  <Table>
    <Table.Header>
      <Table.Row>
        {columns.map((column, index) => (
          <Table.Head key={column} className={index ? 'w-20 text-right sm:w-24' : 'min-w-32'}>
            {column}
          </Table.Head>
        ))}
      </Table.Row>
    </Table.Header>
    <Table.Body>{children}</Table.Body>
  </Table>
);

const Figure = ({ value }: { value: number }) => {
  const format = useFormat();

  return (
    <Table.Cell className="text-right">
      <span className="tabular-nums">{format.number(value)}</span>
    </Table.Cell>
  );
};

/** Each writer's posts going live, drafts open and views in the period, with their most read post. */
export const WritersCard = ({
  websiteId,
  writers,
}: {
  websiteId: string;
  writers: Reports['writers'];
}) => {
  const t = useT();

  return (
    <DashboardCard title={t('Writers')}>
      {writers.length ? (
        <ReportTable columns={[t('Writer'), t('Published'), t('Drafts'), t('Views')]}>
          {writers.map((writer) => (
            <Table.Row
              key={`${writer.authorKind}:${writer.authorId ?? ''}:${writer.authorName ?? ''}`}
            >
              <Table.Cell className="h-auto whitespace-normal">
                <div className="flex min-w-0 flex-col gap-1">
                  <PostAuthor post={writer} />
                  {writer.topPost && (
                    <Link
                      to={websitePath(websiteId, `posts/detail/${writer.topPost.id}`)}
                      className="truncate text-xs text-muted-foreground hover:underline"
                    >
                      {t('Most read: {{title}}', { title: writer.topPost.title || t('Untitled') })}
                    </Link>
                  )}
                </div>
              </Table.Cell>
              <Figure value={writer.published} />
              <Figure value={writer.drafts} />
              <Figure value={writer.views} />
            </Table.Row>
          ))}
        </ReportTable>
      ) : (
        <CardEmpty>{t('No posts in this period.')}</CardEmpty>
      )}
    </DashboardCard>
  );
};

/** Each category's posts going live and views in the period, and the posts in none. */
export const CategoriesCard = ({ categories }: { categories: Reports['categories'] }) => {
  const t = useT();

  return (
    <DashboardCard title={t('Categories')}>
      {categories.length ? (
        <ReportTable columns={[t('Category'), t('Published'), t('Views')]}>
          {categories.map((category) => (
            <Table.Row key={category.id ?? 'none'}>
              <Table.Cell>
                <span
                  className={
                    category.name ? 'block truncate' : 'block truncate text-muted-foreground'
                  }
                >
                  {category.name ?? t('No category')}
                </span>
              </Table.Cell>
              <Figure value={category.published} />
              <Figure value={category.views} />
            </Table.Row>
          ))}
        </ReportTable>
      ) : (
        <CardEmpty>{t('No categories yet.')}</CardEmpty>
      )}
    </DashboardCard>
  );
};

/** The published posts missing something: how many lack each, and the newest of them. */
export const HealthCard = ({
  websiteId,
  health,
}: {
  websiteId: string;
  health: Reports['health'];
}) => {
  const t = useT();
  const format = useFormat();

  const totals = [
    ...GAPS.map((gap) => ({ key: gap, label: t(GAP_LABELS[gap]), posts: health.counts[gap] })),
    ...health.counts.translations.map(({ language, posts }) => ({
      key: language,
      label: t('No {{language}} translation', { language: language.toUpperCase() }),
      posts,
    })),
  ];

  return (
    <DashboardCard title={t('Content health')}>
      <div className="flex flex-wrap gap-2 border-b px-4 py-3">
        {totals.map((total) => (
          <span
            key={total.key}
            className={
              total.posts
                ? 'rounded-md bg-warning/10 px-2 py-1 text-xs text-warning-text'
                : 'rounded-md bg-accent px-2 py-1 text-xs text-muted-foreground'
            }
          >
            {total.label}: {format.number(total.posts)}
          </span>
        ))}
      </div>
      {health.posts.length ? (
        <ul className="divide-y">
          {health.posts.map((post) => (
            <li key={post.id}>
              <Link
                to={websitePath(websiteId, `posts/detail/${post.id}`)}
                className="flex flex-col gap-1 px-4 py-2.5 text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring/70"
              >
                <span className="truncate">{post.title || t('Untitled')}</span>
                <span className="text-xs text-muted-foreground">{lacks(post, t).join(' · ')}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <CardEmpty>{t('Every published post is complete.')}</CardEmpty>
      )}
    </DashboardCard>
  );
};
