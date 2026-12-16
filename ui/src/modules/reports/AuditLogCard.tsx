import { memberQueries } from '@erxes/core-contract/client';
import {
  type Icon,
  IconArchive,
  IconArrowBackUp,
  IconCalendarEvent,
  IconClipboardCheck,
  IconClipboardX,
  IconDeviceFloppy,
  IconFilePlus,
  IconLink,
  IconMessageReply,
  IconPencil,
  IconSend,
  IconTrash,
  IconTrashX,
} from '@tabler/icons-react';
import { cn, MemberLink, useFormat } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';
import type { Outputs } from '~/lib/types.ts';
import { CardEmpty, DashboardCard } from '@/overview/DashboardCard.tsx';

type AuditEntry = Outputs['reports']['get']['auditLog'][number];

/** What happened to a post, and a version a writer saved, as their history lists it. */
export type PostEventKind = Outputs['reports']['writers']['get']['history'][number]['kind'];

/** Each kind's line, as English source text with the post's `{{title}}`, its icon and colour. */
export const POST_EVENTS: Record<PostEventKind, { text: string; icon: Icon; tone?: string }> = {
  saved: { text: 'Saved “{{title}}”', icon: IconDeviceFloppy },
  created: { text: 'Created “{{title}}”', icon: IconFilePlus },
  published: { text: 'Published “{{title}}”', icon: IconSend, tone: 'text-success-text' },
  unpublished: { text: 'Moved “{{title}}” back to draft', icon: IconPencil },
  scheduled: { text: 'Scheduled “{{title}}”', icon: IconCalendarEvent, tone: 'text-info-text' },
  archived: { text: 'Archived “{{title}}”', icon: IconArchive },
  trashed: { text: 'Moved “{{title}}” to the trash', icon: IconTrash, tone: 'text-warning-text' },
  restored: { text: 'Restored “{{title}}”', icon: IconArrowBackUp, tone: 'text-success-text' },
  deleted: { text: 'Deleted “{{title}}” forever', icon: IconTrashX, tone: 'text-destructive' },
  slug_changed: { text: 'Changed the address of “{{title}}”', icon: IconLink },
  review_requested: { text: 'Sent “{{title}}” for review', icon: IconClipboardCheck },
  review_withdrawn: { text: 'Took back the review of “{{title}}”', icon: IconClipboardX },
  review_accepted: { text: 'Took on the review of “{{title}}”', icon: IconClipboardCheck },
  sent_back: { text: 'Sent “{{title}}” back for changes', icon: IconMessageReply },
};

/** A kind's icon in its colour. */
export const EventIcon = ({ kind }: { kind: PostEventKind }) => {
  const { icon: KindIcon, tone } = POST_EVENTS[kind];

  return (
    <KindIcon className={cn('size-4 shrink-0', tone ?? 'text-muted-foreground')} aria-hidden />
  );
};

const Entry = ({ entry }: { entry: AuditEntry }) => {
  const t = useT();
  const format = useFormat();

  return (
    <li className="flex items-center gap-3 px-4 py-2.5 text-sm">
      <EventIcon kind={entry.kind} />
      <span className="w-24 shrink-0 truncate sm:w-40">
        {entry.userId ? (
          <MemberLink memberId={entry.userId} members={memberQueries} />
        ) : (
          <span className="text-muted-foreground">{t('Automatic')}</span>
        )}
      </span>
      <span className="min-w-0 flex-1 truncate">
        {t(POST_EVENTS[entry.kind].text, { title: entry.postTitle || t('Untitled') })}
      </span>
      <span className="shrink-0 text-xs text-muted-foreground">{format.dateTime(entry.at)}</span>
    </li>
  );
};

/**
 * The period's latest things members did to posts, newest first: who, what and when. The
 * schedule and the trash's own clean-up show as automatic.
 */
export const AuditLogCard = ({ log }: { log: AuditEntry[] }) => {
  const t = useT();

  return (
    <DashboardCard title={t('Audit log')}>
      {log.length ? (
        <ul className="divide-y">
          {log.map((entry) => (
            <Entry key={entry.id} entry={entry} />
          ))}
        </ul>
      ) : (
        <CardEmpty>{t('Nothing happened to posts in this period.')}</CardEmpty>
      )}
    </DashboardCard>
  );
};
