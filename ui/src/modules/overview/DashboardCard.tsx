import { cn } from 'erxes-ui';
import type { ReactNode } from 'react';

/** A card of the overview, as eCommerce's overview draws them; only the overview uses it. */
export const DashboardCard = ({
  title,
  actions,
  children,
  className,
}: {
  /** Already translated. */
  title: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) => (
  <section className={cn('rounded-lg border bg-background', className)}>
    <header className="flex items-center justify-between gap-3 border-b px-4 py-3">
      <h2 className="text-sm font-semibold">{title}</h2>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
    {children}
  </section>
);

/** A line in a card saying it has nothing to show. */
export const CardEmpty = ({ children }: { children: ReactNode }) => (
  <p className="p-4 text-sm text-muted-foreground">{children}</p>
);
