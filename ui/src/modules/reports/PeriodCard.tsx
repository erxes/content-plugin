import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { cn, Skeleton, useFormat } from 'erxes-ui';
import type { ReactNode } from 'react';
import { useT } from '~/i18n/i18n.ts';
import type { Inputs, Outputs } from '~/lib/types.ts';
import { orpc } from '~/orpc.ts';
import { DashboardCard } from './DashboardCard.tsx';
import { CardPeriodPicker, type PeriodCardName, useCardPeriod } from './PeriodPicker.tsx';
import type { Workbook } from './workbooks.ts';

type Writer = Outputs['reports']['writers']['get'];

type Website = Outputs['reports']['get'];

/** What a website's report and a writer's both hold; `writers` is a list in one, a count in the other. */
type Shared = Pick<Website, Exclude<keyof Website & keyof Writer, 'writers'>>;

/** The API's name for the posts in no category. */
export const NO_CATEGORY = 'none';

/** Whose posts a card reports on: the website's or one writer's on it, all or one category's. */
export interface ReportSource {
  websiteId: string;
  authorId?: string;
  /** A category's id, or `none` for the posts in no category. */
  categoryId?: string;
}

/** A report's range, as every report procedure takes it. */
export type RangeInput = Pick<Inputs['reports']['get'], 'from' | 'to' | 'timeZone'>;

/** What a card draws from: its source's report over its own days, as the website's or a writer's. */
export interface CardReport {
  data: Shared;
  website: Website | undefined;
  writer: Writer | undefined;
  input: RangeInput;
}

/** A line saying since when views are counted, when the period starts before they are kept. */
export const ViewsSince = ({ since, className }: { since: string | null; className?: string }) => {
  const t = useT();
  const format = useFormat();

  return since ? (
    <p className={cn('text-sm text-muted-foreground', className)}>
      {t('Views counted from {{date}}', { date: format.date(`${since}T12:00:00`) })}
    </p>
  ) : null;
};

/**
 * The source's report over a range. Cards on the same days ask for the same report, so only a
 * card with days of its own loads another.
 */
export const useSourceReport = (
  { websiteId, authorId = '', categoryId }: ReportSource,
  input: RangeInput,
) => {
  const website = useQuery({
    ...orpc.reports.get.queryOptions({ input: { websiteId, categoryId, ...input } }),
    enabled: !authorId,
    placeholderData: keepPreviousData,
  });

  const writer = useQuery({
    ...orpc.reports.writers.get.queryOptions({
      input: { websiteId, authorId, categoryId, ...input },
    }),
    enabled: Boolean(authorId),
    placeholderData: keepPreviousData,
  });

  const { data, error, isPlaceholderData } = authorId ? writer : website;

  return {
    data,
    website: website.data,
    writer: writer.data,
    error,
    loading: isPlaceholderData,
  };
};

/**
 * A report's card with its own dates in its header: the page's until the member picks others.
 * What it draws and what it exports follow them.
 */
export const PeriodCard = ({
  card,
  title,
  source,
  exportAs,
  countsViews = false,
  className,
  children,
}: {
  card: PeriodCardName;
  /** Already translated. */
  title: string;
  source: ReportSource;
  /** What its own export writes; without it, the card has none. */
  exportAs?: (report: CardReport) => Workbook | undefined;
  /** Whether it counts views, which are kept for a while only. */
  countsViews?: boolean;
  className?: string;
  children: (report: CardReport) => ReactNode;
}) => {
  const period = useCardPeriod(card);
  const { data, website, writer, error, loading } = useSourceReport(source, period.input);
  const report = data && { data, website, writer, input: period.input };

  return (
    <DashboardCard
      title={title}
      className={className}
      actions={<CardPeriodPicker title={title} state={period} />}
      exportAs={report && !loading ? exportAs?.(report) : undefined}
      range={period.range}
    >
      {error && (
        <p role="alert" className="p-4 text-sm text-destructive-text">
          {error.message}
        </p>
      )}
      {!error && !report && <Skeleton className="m-4 h-48" />}
      {!error && report && (
        // The days before stay in sight, faded and still, until the new ones arrive.
        <div
          // Other days close the posts opened from the last ones.
          key={`${String(period.range.from)}-${String(period.range.to)}`}
          className={cn('flex min-h-0 flex-1 flex-col', loading && 'opacity-50')}
          inert={loading}
        >
          {countsViews && period.own && (
            <ViewsSince since={report.data.viewsSince} className="px-4 pt-4" />
          )}
          {children(report)}
        </div>
      )}
    </DashboardCard>
  );
};
