import { cn, useFormat } from 'erxes-ui';
import { Link } from 'react-router-dom';
import { useT } from '~/i18n/i18n.ts';
import type { Outputs } from '~/lib/types.ts';
import { websitePath } from '~/lib/website.ts';
import { CardEmpty, DashboardCard } from './DashboardCard.tsx';
import { PeriodCard, type ReportSource } from './PeriodCard.tsx';
import { EventIcon } from './EventIcon.tsx';
import { POST_EVENTS, type PostEventKind } from './postEvents.ts';
import type { SheetText, Sheets } from './reportSheets.ts';
import { cardBook, historySheet, openDraftsSheet, qualitySheet } from './workbooks.ts';

type Writer = Outputs['reports']['writers']['get'];

/** A card's export of a writer's report, once that report is there. */
const writerBook = (
  writer: Writer | undefined,
  build: (writer: Writer, text: SheetText) => Sheets[number],
) => (writer ? cardBook((text) => build(writer, text)) : undefined);

type QualityKey = keyof Writer['quality']['theirs'];

/** Each quality figure as English source text, and whether fewer is better. */
const QUALITY: { key: QualityKey; label: string }[] = [
  { key: 'published', label: 'Posts published' },
  { key: 'noThumbnail', label: 'Published without a thumbnail' },
  { key: 'noExcerpt', label: 'Published without an excerpt' },
  { key: 'noCategory', label: 'Published in no category' },
  { key: 'averageWords', label: 'Average words' },
];

/** Their posts' completeness and length, beside what a writer averages. */
export const QualityCard = ({ source }: { source: ReportSource }) => {
  const t = useT();
  const format = useFormat();

  return (
    <PeriodCard
      card="quality"
      title={t('Quality')}
      source={source}
      exportAs={({ writer }) =>
        writerBook(writer, (each, text) => qualitySheet(each.quality, text))
      }
    >
      {({ writer }) =>
        writer && (
          <dl className="divide-y">
            {QUALITY.map(({ key, label }) => (
              <div key={key} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <dt className="flex-1">{t(label)}</dt>
                <dd className="font-semibold tabular-nums">
                  {format.number(writer.quality.theirs[key])}
                </dd>
                <dd className="w-36 text-right text-xs text-muted-foreground">
                  {t("Writers' average {{value}}", {
                    value: format.number(writer.quality.desk[key]),
                  })}
                </dd>
              </div>
            ))}
          </dl>
        )
      }
    </PeriodCard>
  );
};

/** Kinds after which the post may be gone or in the trash, so the line opens nothing. */
const GONE = new Set<PostEventKind>(['trashed', 'deleted']);

const rowClass = 'flex items-center gap-3 px-4 py-2.5 text-sm';

const History = ({ websiteId, history }: { websiteId: string; history: Writer['history'] }) => {
  const t = useT();
  const format = useFormat();

  if (!history.length) {
    return <CardEmpty>{t('Nothing saved or done to posts in this period.')}</CardEmpty>;
  }

  return (
    <ul className="divide-y">
      {history.map((entry) => {
        const line = (
          <>
            <EventIcon event={POST_EVENTS[entry.kind]} />
            <span className="min-w-0 flex-1 truncate">
              {t(POST_EVENTS[entry.kind].text, { title: entry.title || t('Untitled') })}
            </span>
            <span className="shrink-0 text-xs text-muted-foreground">
              {format.dateTime(entry.at)}
            </span>
          </>
        );

        return (
          <li key={`${entry.kind}-${entry.postId}-${entry.at.toISOString()}`}>
            {GONE.has(entry.kind) ? (
              <div className={rowClass}>{line}</div>
            ) : (
              <Link
                to={websitePath(websiteId, `posts/detail/${entry.postId}`)}
                className={cn(
                  rowClass,
                  'hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring/70',
                )}
              >
                {line}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
};

/** What they did in the card's days, newest first: versions saved and what they did to posts. */
export const HistoryCard = ({ source }: { source: ReportSource }) => {
  const t = useT();

  return (
    <PeriodCard
      card="history"
      title={t('Activity')}
      source={source}
      exportAs={({ writer }) =>
        writerBook(writer, (each, text) => historySheet(each.history, text))
      }
    >
      {({ writer }) => writer && <History websiteId={source.websiteId} history={writer.history} />}
    </PeriodCard>
  );
};

/** Their drafts, the longest untouched first, with the days since each was saved. */
export const OpenDraftsCard = ({
  websiteId,
  drafts,
}: {
  websiteId: string;
  drafts: Writer['openDrafts'];
}) => {
  const t = useT();

  return (
    <DashboardCard
      title={t('Open drafts')}
      actions={<span className="text-xs text-muted-foreground">{t('Now')}</span>}
      exportAs={cardBook((text) => openDraftsSheet(drafts, text))}
    >
      {drafts.length ? (
        <ul className="divide-y">
          {drafts.map((draft) => {
            const days = draft.idleDays;

            return (
              <li key={draft.id}>
                <Link
                  to={websitePath(websiteId, `posts/detail/${draft.id}`)}
                  className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring/70"
                >
                  <span
                    className={cn(
                      'w-12 shrink-0 tabular-nums',
                      days >= 30 ? 'font-semibold text-destructive' : 'text-muted-foreground',
                    )}
                  >
                    {t('{{days}} d', { days })}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{draft.title || t('Untitled')}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <CardEmpty>{t('No drafts open.')}</CardEmpty>
      )}
    </DashboardCard>
  );
};
