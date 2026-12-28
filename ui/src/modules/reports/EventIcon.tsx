import { cn } from 'erxes-ui';
import type { EventStyle } from './postEvents.ts';

/** An event's icon in its colour. */
export const EventIcon = ({ event: { icon: KindIcon, tone } }: { event: EventStyle }) => (
  <KindIcon className={cn('size-4 shrink-0', tone ?? 'text-muted-foreground')} aria-hidden />
);
