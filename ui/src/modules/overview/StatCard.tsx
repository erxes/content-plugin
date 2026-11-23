import { cn } from 'erxes-ui';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

type Tone = 'neutral' | 'info' | 'success' | 'warning';

const TONES: Record<Tone, string> = {
  neutral: 'bg-accent text-foreground',
  info: 'bg-info/10 text-info',
  success: 'bg-success/10 text-success-text',
  warning: 'bg-warning/10 text-warning-text',
};

/** One figure of the overview, as eCommerce's: its icon, label, value and a line under it. */
export const StatCard = ({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'neutral',
  to,
}: {
  /** Already translated. */
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon: React.ElementType;
  tone?: Tone;
  /** The list it counts, opened with the same filter. */
  to?: string;
}) => {
  const body = (
    // Two to a row on phones: the icon sits above the figure there.
    <div className="flex h-full flex-col items-start gap-2 rounded-lg border bg-background p-3 transition-colors sm:flex-row sm:gap-3 sm:p-4">
      <span
        className={cn('flex size-9 shrink-0 items-center justify-center rounded-md', TONES[tone])}
      >
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className="mt-0.5 text-lg leading-tight font-semibold break-words tabular-nums sm:text-2xl">
          {value}
        </p>
        {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      </div>
    </div>
  );

  return to ? (
    <Link
      to={to}
      className="block rounded-lg outline-offset-2 hover:[&>div]:bg-accent/40 focus-visible:outline-2 focus-visible:outline-ring/70"
    >
      {body}
    </Link>
  ) : (
    body
  );
};
