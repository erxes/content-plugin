import { memberQueries } from '@erxes/core-contract/client';
import { IconWorld } from '@tabler/icons-react';
import { Avatar, memberName, Table, useFormat, useMembersById } from 'erxes-ui';
import { Link } from 'react-router-dom';
import { useT } from '~/i18n/i18n.ts';
import { websitePath } from '~/lib/website.ts';
import { CardEmpty, DashboardCard } from './DashboardCard.tsx';
import { Figure } from './ReportCards.tsx';
import type { Reports } from './reportSheets.ts';

type Writer = Reports['writers'][number];

const rowKey = (writer: Writer) =>
  `${writer.authorKind}:${writer.authorId ?? ''}:${writer.authorName ?? ''}`;

/** A writer's share of the top writer's views, as a bar's width. */
const share = (views: number, most: number) => `${most ? Math.round((views / most) * 100) : 0}%`;

/** Who wrote: their picture or initial, their name, and the post of theirs read the most. */
const WriterCell = ({
  websiteId,
  writer,
  name,
  avatarUrl,
}: {
  websiteId: string;
  writer: Writer;
  name: string;
  avatarUrl?: string;
}) => {
  const t = useT();
  const isMember = writer.authorKind === 'member' && writer.authorId;

  return (
    <div className="flex min-w-0 items-center gap-3 px-2 py-2">
      <Avatar size="xl">
        <Avatar.Image src={avatarUrl} alt="" />
        <Avatar.Fallback>
          {writer.authorKind === 'website' && !writer.authorName ? (
            <IconWorld className="size-4" aria-hidden />
          ) : (
            name.charAt(0)
          )}
        </Avatar.Fallback>
      </Avatar>
      <div className="flex min-w-0 flex-1 flex-col">
        {isMember ? (
          <Link
            to={websitePath(websiteId, `reports/writers/${writer.authorId}`)}
            title={t('Open report')}
            className="truncate font-medium hover:underline"
          >
            {name}
          </Link>
        ) : (
          <span className="truncate font-medium">{name}</span>
        )}
        {writer.topPost ? (
          <Link
            to={websitePath(websiteId, `posts/detail/${writer.topPost.id}`)}
            className="truncate text-xs text-muted-foreground hover:underline"
          >
            {t('Most read: {{title}}', { title: writer.topPost.title || t('Untitled') })}
          </Link>
        ) : (
          <span className="truncate text-xs text-muted-foreground">{t('Nothing read yet')}</span>
        )}
      </div>
    </div>
  );
};

/** Views, and a bar of them against the top writer's. */
const ViewsCell = ({ views, most }: { views: number; most: number }) => {
  const format = useFormat();

  return (
    <Table.Cell>
      <div className="flex items-center gap-3 px-2">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full w-(--share) rounded-full bg-primary"
            style={{ '--share': share(views, most) }}
          />
        </div>
        <span className="w-16 text-right font-medium tabular-nums">{format.number(views)}</span>
      </div>
    </Table.Cell>
  );
};

const LeaderboardHead = () => {
  const t = useT();

  return (
    <Table.Header>
      <Table.Row>
        <Table.Head className="w-10 text-right">#</Table.Head>
        <Table.Head className="w-72">{t('Writer')}</Table.Head>
        {[
          t('Written'),
          t('Edited'),
          t('In review'),
          t('Scheduled'),
          t('Published'),
          t('Drafts'),
          t('Trashed'),
        ].map((label) => (
          <Table.Head key={label} className="w-24 text-right">
            {label}
          </Table.Head>
        ))}
        <Table.Head className="w-56 text-right">{t('Views')}</Table.Head>
        <Table.Head className="w-24 text-right">{t('Per post')}</Table.Head>
        <Table.Head className="w-28 text-right">{t('Average words')}</Table.Head>
      </Table.Row>
    </Table.Header>
  );
};

/**
 * Each writer's posts written, edited, in review, scheduled, going live, open and moved to the Trash, views
 * beside the top writer's, views per post and words in the period, with their most read post; a
 * member's name opens their report.
 */
export const WritersTable = ({
  websiteId,
  writers,
}: {
  websiteId: string;
  writers: Reports['writers'];
}) => {
  const t = useT();

  const members = useMembersById(
    writers.flatMap((writer) =>
      writer.authorKind === 'member' && writer.authorId ? [writer.authorId] : [],
    ),
    memberQueries,
  );

  const most = Math.max(0, ...writers.map((writer) => writer.views));

  const nameOf = (writer: Writer) => {
    const member = writer.authorId ? members.get(writer.authorId) : undefined;

    if (writer.authorKind === 'member' && member) return memberName(member);

    return writer.authorName ?? t(writer.authorKind === 'customer' ? 'Customer' : 'Website');
  };

  if (!writers.length) return <CardEmpty>{t('No posts in this period.')}</CardEmpty>;

  return (
    <div className="overflow-x-auto">
      <Table className="min-w-6xl">
        <LeaderboardHead />
        <Table.Body>
          {writers.map((writer, index) => (
            <Table.Row key={rowKey(writer)}>
              <Table.Cell className="text-right">
                <span className="block px-2 text-muted-foreground tabular-nums">{index + 1}</span>
              </Table.Cell>
              <Table.Cell className="max-w-0">
                <WriterCell
                  websiteId={websiteId}
                  writer={writer}
                  name={nameOf(writer)}
                  avatarUrl={
                    (writer.authorId && members.get(writer.authorId)?.avatarUrl) || undefined
                  }
                />
              </Table.Cell>
              <Figure value={writer.created} />
              <Figure value={writer.edited} />
              <Figure value={writer.inReview} />
              <Figure value={writer.scheduled} />
              <Figure value={writer.published} />
              <Figure value={writer.drafts} />
              <Figure value={writer.trashed} />
              <ViewsCell views={writer.views} most={most} />
              <Figure value={writer.published ? Math.round(writer.views / writer.published) : 0} />
              <Figure value={writer.averageWords} />
            </Table.Row>
          ))}
        </Table.Body>
      </Table>
    </div>
  );
};

/** The website's writers in the period, the most read first. */
export const WritersCard = (props: Parameters<typeof WritersTable>[0]) => {
  const t = useT();

  return (
    <DashboardCard title={t('Writer leaderboard')}>
      <WritersTable {...props} />
    </DashboardCard>
  );
};
