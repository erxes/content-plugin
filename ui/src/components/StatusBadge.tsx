import { Badge } from 'erxes-ui';
import { humanize } from '~/lib/format.ts';
import { useT } from '~/i18n/i18n.ts';

type Variant = 'secondary' | 'success' | 'warning' | 'destructive' | 'info';

const VARIANTS: Record<string, Variant> = {
  published: 'success',
  draft: 'secondary',
  scheduled: 'info',
  archived: 'warning',
  active: 'success',
  inactive: 'secondary',
  paused: 'warning',
  pending: 'warning',
  approved: 'success',
  spam: 'destructive',
};

export const StatusBadge = ({ status, className }: { status: string; className?: string }) => {
  const t = useT();

  return (
    <Badge variant={VARIANTS[status] ?? 'secondary'} className={className}>
      {t(humanize(status))}
    </Badge>
  );
};
