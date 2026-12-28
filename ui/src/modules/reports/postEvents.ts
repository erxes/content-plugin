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
import type { Outputs } from '~/lib/types.ts';

/** What happened to a post, and a version a writer saved, as their history lists it. */
export type PostEventKind = Outputs['reports']['writers']['get']['history'][number]['kind'];

/** An event's icon, and its colour when it has one. */
export interface EventStyle {
  icon: Icon;
  tone?: string;
}

/** Each kind's line, as English source text with the post's `{{title}}`, its icon and colour. */
export const POST_EVENTS: Record<PostEventKind, EventStyle & { text: string }> = {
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
