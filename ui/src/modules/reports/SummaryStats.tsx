import {
  IconClock,
  IconEye,
  IconFilePlus,
  IconHourglass,
  IconPencil,
  IconSend,
  IconTrash,
  IconTrashX,
  IconTypography,
} from '@tabler/icons-react';
import { useFormat } from 'erxes-ui';
import { useAccess } from '~/lib/access.tsx';
import { useT } from '~/i18n/i18n.ts';
import type { Outputs } from '~/lib/types.ts';
import { websitePath } from '~/lib/website.ts';
import { filteredList, ownRules } from './AttentionCards.tsx';
import type { ReportSource } from './PeriodCard.tsx';
import { StatCard } from './StatCard.tsx';
import { useChange } from './useChange.ts';

type Shared = Outputs['reports']['get'];

type Writer = Outputs['reports']['writers']['get'];

type Summary = Shared['summary'];

/** The figures every report opens with, compared with the range before where it has one. */
const useFigures = (summary: Summary, viewsSince: string | null) => {
  const t = useT();
  const format = useFormat();
  const change = useChange();
  const allTime = !summary.previous;

  return {
    created: change(
      { current: summary.created, previous: summary.previous?.created ?? null },
      { allTime },
    ),
    published: change(
      { current: summary.published, previous: summary.previous?.published ?? null },
      { allTime },
    ),
    views: change(
      { current: summary.views, previous: summary.previous?.views ?? null },
      { allTime, since: viewsSince },
    ),
    deleted: change(
      { current: summary.deleted ?? 0, previous: summary.previous?.deleted ?? null },
      { allTime },
    ),
    hours: (hours: number | null) =>
      hours === null ? '–' : t('{{hours}} h', { hours: format.number(hours) }),
  };
};

const perPost = (views: number, posts: number) => (posts ? Math.round(views / posts) : 0);

/** Posts moved to the trash in the period, how many came back, and those deleted forever. */
const TrashStats = ({
  websiteId,
  summary,
  deleted,
}: {
  websiteId: string;
  summary: Summary;
  /** How the deleted posts compare with the period before. */
  deleted: string;
}) => {
  const t = useT();
  const format = useFormat();
  const { can } = useAccess();

  return (
    <>
      <StatCard
        label={t('Moved to trash')}
        value={format.number(summary.trashed)}
        hint={t('{{posts}} restored', { posts: format.number(summary.restored) })}
        icon={IconTrash}
        tone="warning"
        to={can('post.delete') ? websitePath(websiteId, 'trash/posts') : undefined}
      />
      {summary.deleted !== null && (
        <StatCard
          label={t('Deleted forever')}
          value={format.number(summary.deleted)}
          hint={deleted}
          icon={IconTrashX}
        />
      )}
    </>
  );
};

/**
 * The website report's figures: output, drafts and scheduled posts, views, time to go live, and
 * the posts moved to the trash and deleted forever; a category's, views per post instead of the
 * deleted, which leave no trace of their categories.
 */
export const SummaryStats = ({
  source,
  data,
}: {
  source: ReportSource;
  data: Pick<Shared, 'summary' | 'viewsSince'>;
}) => {
  const t = useT();
  const format = useFormat();
  const { summary } = data;
  const { websiteId } = source;
  const figures = useFigures(summary, data.viewsSince);

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <StatCard
        label={t('Posts written')}
        value={format.number(summary.created)}
        hint={figures.created}
        icon={IconFilePlus}
      />
      <StatCard
        label={t('Posts published')}
        value={format.number(summary.published)}
        hint={figures.published}
        icon={IconSend}
        tone="success"
      />
      <StatCard
        label={t('Drafts open')}
        value={format.number(summary.drafts)}
        hint={t('{{posts}} untouched for 30 days', { posts: format.number(summary.staleDrafts) })}
        icon={IconPencil}
        tone="warning"
        to={filteredList(websiteId, 'posts', { status: 'draft', ...ownRules(source) })}
      />
      <StatCard
        label={t('Scheduled')}
        value={format.number(summary.scheduled)}
        hint={
          summary.nextScheduledAt
            ? t('Next {{date}}', { date: format.dateTime(summary.nextScheduledAt) })
            : t('Nothing waiting')
        }
        icon={IconClock}
        tone="info"
        to={filteredList(websiteId, 'posts', { status: 'scheduled', ...ownRules(source) })}
      />
      <StatCard
        label={t('Views')}
        value={format.number(summary.views)}
        hint={figures.views}
        icon={IconEye}
        tone="info"
      />
      <StatCard
        label={t('Median time to publish')}
        value={figures.hours(summary.hoursToPublish)}
        hint={
          summary.previous
            ? t('{{hours}} the period before', {
                hours: figures.hours(summary.previous.hoursToPublish),
              })
            : t('From writing to going live')
        }
        icon={IconHourglass}
      />
      {summary.deleted === null && (
        <StatCard
          label={t('Views per post')}
          value={format.number(perPost(summary.views, summary.published))}
          icon={IconEye}
        />
      )}
      <TrashStats websiteId={websiteId} summary={summary} deleted={figures.deleted} />
    </div>
  );
};

/**
 * A writer's figures, against the range before and what the website's writers average, and the
 * posts they moved to the trash and deleted forever.
 */
export const WriterStats = ({
  websiteId,
  authorId,
  data,
}: {
  websiteId: string;
  authorId: string;
  data: Writer;
}) => {
  const t = useT();
  const format = useFormat();
  const { summary, desk } = data;
  const figures = useFigures(summary, data.viewsSince);

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <StatCard
        label={t('Posts written')}
        value={format.number(summary.created)}
        hint={figures.created}
        icon={IconFilePlus}
      />
      <StatCard
        label={t('Posts published')}
        value={format.number(summary.published)}
        hint={figures.published}
        icon={IconSend}
        tone="success"
      />
      <StatCard
        label={t('Drafts / scheduled')}
        value={`${format.number(summary.drafts)} / ${format.number(summary.scheduled)}`}
        hint={t('{{posts}} untouched for 30 days', { posts: format.number(summary.staleDrafts) })}
        icon={IconPencil}
        tone="warning"
        to={filteredList(websiteId, 'posts', { status: 'draft', authorId })}
      />
      <StatCard
        label={t('Views')}
        value={format.number(summary.views)}
        hint={
          data.rank
            ? t('#{{rank}} of {{writers}} writers', {
                rank: data.rank,
                writers: data.writers,
              })
            : figures.views
        }
        icon={IconEye}
        tone="info"
      />
      <StatCard
        label={t('Views per post')}
        value={format.number(perPost(summary.views, summary.published))}
        hint={t("Writers' average {{value}}", {
          value: format.number(perPost(desk.views, desk.published)),
        })}
        icon={IconEye}
      />
      <StatCard
        label={t('Average words')}
        value={format.number(data.quality.theirs.averageWords)}
        hint={t("Writers' average {{value}}", { value: format.number(desk.averageWords) })}
        icon={IconTypography}
      />
      <TrashStats websiteId={websiteId} summary={summary} deleted={figures.deleted} />
    </div>
  );
};
