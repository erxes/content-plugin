import { IconClock, IconEye, IconPencil, IconSend } from '@tabler/icons-react';
import { useFormat } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';
import { filteredList, ownRules } from './AttentionCards.tsx';
import { CategoriesCard } from './CategoriesCard.tsx';
import type { ReportSource } from './PeriodCard.tsx';
import type { Reports } from './reportSheets.ts';
import { ViewsCard } from './SharedCards.tsx';
import { StatCard } from './StatCard.tsx';
import { TopPostsCard } from './TopPostsCard.tsx';

/** What a company follows: what went live, how much it was read, and what waits. */
export const CompanyStats = ({
  source,
  data: { summary },
}: {
  source: ReportSource;
  data: Pick<Reports, 'summary'>;
}) => {
  const t = useT();
  const format = useFormat();
  const { websiteId } = source;

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <StatCard
        label={t('Posts published')}
        value={format.number(summary.published)}
        icon={IconSend}
        tone="success"
      />
      <StatCard
        label={t('Views')}
        value={format.number(summary.views)}
        icon={IconEye}
        tone="info"
      />
      <StatCard
        label={t('Drafts open')}
        value={format.number(summary.drafts)}
        icon={IconPencil}
        tone="warning"
        to={filteredList(websiteId, 'posts', { status: 'draft', ...ownRules(source) })}
      />
      <StatCard
        label={t('Scheduled')}
        value={format.number(summary.scheduled)}
        icon={IconClock}
        tone="info"
        to={filteredList(websiteId, 'posts', { status: 'scheduled', ...ownRules(source) })}
      />
    </div>
  );
};

/**
 * A company website's report over the period: what went live, how much it was read, what waits,
 * the views day by day, the most read posts and each category's. A newsroom's report adds the
 * writers, the review step, content health and the audit log.
 */
export const CompanyReport = ({ websiteId, data }: { websiteId: string; data: Reports }) => (
  <>
    <CompanyStats source={{ websiteId }} data={data} />
    <ViewsCard source={{ websiteId }} />
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <TopPostsCard source={{ websiteId }} showAuthor={false} />
      <CategoriesCard source={{ websiteId }} />
    </div>
  </>
);
