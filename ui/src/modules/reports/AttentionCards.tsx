import { IconChevronRight } from '@tabler/icons-react';
import { Badge, useFormat } from 'erxes-ui';
import { Link } from 'react-router-dom';
import { useT } from '~/i18n/i18n.ts';
import { languageName } from '~/lib/format.ts';
import type { Outputs } from '~/lib/types.ts';
import { websitePath } from '~/lib/website.ts';
import { CardEmpty, DashboardCard } from './DashboardCard.tsx';
import { NO_CATEGORY, type ReportSource } from './PeriodCard.tsx';
import { attentionSheet, cardBook, upcomingSheet } from './workbooks.ts';

type Overview = Outputs['overview']['get'];

/** A list's address with its filter bar set to one condition, so it opens filtered. */
export const filteredList = (websiteId: string, list: string, rules: Record<string, string>) =>
  `${websitePath(websiteId, list)}?advanced=${encodeURIComponent(
    JSON.stringify({
      match: 'all',
      rules: Object.entries(rules).map(([path, value]) => ({
        path: `subject.${path}`,
        op: 'eq',
        value,
      })),
    }),
  )}`;

/** The list's rules for a report of one writer or one category; the list has none for no category. */
export const ownRules = ({
  authorId,
  categoryId,
}: Pick<ReportSource, 'authorId' | 'categoryId'>): Record<string, string> => ({
  ...(authorId && { authorId }),
  ...(categoryId && categoryId !== NO_CATEGORY && { categoryIds: categoryId }),
});

/** A row that opens what it counts or names. */
const Row = ({ to, children }: { to: string; children: React.ReactNode }) => (
  <li>
    <Link
      to={to}
      className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring/70"
    >
      {children}
      <IconChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  </li>
);

/** What waits on someone: drafts, draft pages, and posts each other language lacks. */
export const NeedsAttention = ({
  websiteId,
  attention,
}: {
  websiteId: string;
  attention: Overview['attention'];
}) => {
  const t = useT();
  const format = useFormat();

  const rows = [
    {
      key: 'drafts',
      label: t('Draft posts'),
      total: attention.drafts,
      to: filteredList(websiteId, 'posts', { status: 'draft' }),
    },
    {
      key: 'pages',
      label: t('Draft pages'),
      total: attention.draftPages,
      to: filteredList(websiteId, 'pages', { status: 'draft' }),
    },
    ...attention.untranslated.map(({ language, posts }) => ({
      key: `language-${language}`,
      label: t('Published posts not in {{language}}', { language: t(languageName(language)) }),
      total: posts,
      to: filteredList(websiteId, 'posts', { language }),
    })),
  ].filter((row) => row.total > 0);

  return (
    <DashboardCard
      title={t('Needs attention')}
      exportAs={cardBook((text) => attentionSheet(attention, text))}
    >
      {rows.length ? (
        <ul className="divide-y">
          {rows.map((row) => (
            <Row key={row.key} to={row.to}>
              <span className="min-w-0 flex-1 truncate">{row.label}</span>
              <Badge variant="secondary">{format.number(row.total)}</Badge>
            </Row>
          ))}
        </ul>
      ) : (
        <CardEmpty>{t('Nothing is waiting on you.')}</CardEmpty>
      )}
    </DashboardCard>
  );
};

/** What publishes or leaves the website in the coming week, soonest first. */
export const ComingUp = ({
  websiteId,
  upcoming,
}: {
  websiteId: string;
  upcoming: Overview['upcoming'];
}) => {
  const t = useT();
  const format = useFormat();

  return (
    <DashboardCard
      title={t('Coming up this week')}
      exportAs={cardBook((text) => upcomingSheet(upcoming, text))}
    >
      {upcoming.length ? (
        <ul className="divide-y">
          {upcoming.map((item) => (
            <Row
              key={`${item.event}-${item.id}`}
              to={websitePath(websiteId, `posts/detail/${item.id}`)}
            >
              <span className="w-32 shrink-0 text-xs text-muted-foreground tabular-nums">
                {format.dateTime(item.at)}
              </span>
              <span className="min-w-0 flex-1 truncate">{item.title || t('Untitled')}</span>
              <Badge variant={item.event === 'publish' ? 'info' : 'secondary'}>
                {t(item.event === 'publish' ? 'Publishes' : 'Archives')}
              </Badge>
            </Row>
          ))}
        </ul>
      ) : (
        <CardEmpty>{t('Nothing is scheduled this week.')}</CardEmpty>
      )}
    </DashboardCard>
  );
};
