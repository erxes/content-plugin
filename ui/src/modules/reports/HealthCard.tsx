import { useFormat } from 'erxes-ui';
import { Link } from 'react-router-dom';
import { useT } from '~/i18n/i18n.ts';
import { websitePath } from '~/lib/website.ts';
import { CardEmpty, DashboardCard } from '@/overview/DashboardCard.tsx';
import { filteredList } from '@/overview/OverviewCards.tsx';
import { GAP_LABELS, GAPS, lacks, type Reports } from './reportSheets.ts';

const CHIP = {
  some: 'rounded-md bg-warning/10 px-2 py-1 text-xs text-warning-text',
  none: 'rounded-md bg-accent px-2 py-1 text-xs text-muted-foreground',
};

/** Counts of what to fix, each opening the list it counts. */
const TodoList = ({
  items,
}: {
  items: { key: string; label: string; posts: number; to: string }[];
}) => {
  const format = useFormat();

  return (
    <ul className="divide-y border-b">
      {items.map((item) => (
        <li key={item.key}>
          <Link
            to={item.to}
            className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring/70"
          >
            <span
              className={
                item.posts ? 'w-8 font-semibold text-warning-text tabular-nums' : 'w-8 tabular-nums'
              }
            >
              {format.number(item.posts)}
            </span>
            <span>{item.label}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
};

/**
 * What to fix: drafts left alone and scheduled posts going live together, each opening its
 * list; then the published posts missing something, how many lack each and the newest of them.
 */
export const HealthCard = ({
  websiteId,
  health,
  staleDrafts,
}: {
  websiteId: string;
  health: Reports['health'];
  staleDrafts: number;
}) => {
  const t = useT();
  const format = useFormat();

  const todo = [
    {
      key: 'stale',
      label: t('Drafts untouched for 30 days'),
      posts: staleDrafts,
      to: filteredList(websiteId, 'posts', { status: 'draft' }),
    },
    {
      key: 'slot',
      label: t('Scheduled posts going live at the same time'),
      posts: health.counts.sameSlot,
      to: filteredList(websiteId, 'posts', { status: 'scheduled' }),
    },
  ];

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
      <TodoList items={todo} />
      <div className="flex flex-wrap gap-2 border-b px-4 py-3">
        {totals.map((total) => (
          <span key={total.key} className={total.posts ? CHIP.some : CHIP.none}>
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
