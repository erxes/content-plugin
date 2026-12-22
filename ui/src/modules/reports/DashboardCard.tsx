import { cn } from 'erxes-ui';
import type { ReactNode } from 'react';
import { ExportButton } from './ExportButton.tsx';
import type { Workbook } from './workbooks.ts';

/** A card of a report, as eCommerce's overview draws them. */
export const DashboardCard = ({
  title,
  actions,
  children,
  className,
  exportAs,
}: {
  /** Already translated. */
  title: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  /** What the card's own export writes: its sheet. */
  exportAs?: Workbook;
}) => (
  <section className={cn('rounded-lg border bg-background', className)}>
    <header className="flex items-center justify-between gap-3 border-b px-4 py-3">
      <h2 className="text-sm font-semibold">{title}</h2>
      {(actions || exportAs) && (
        <div className="flex shrink-0 items-center gap-2">
          {actions}
          {exportAs && <ExportButton title={title} card={title} workbook={() => exportAs} />}
        </div>
      )}
    </header>
    {children}
  </section>
);

/** A line in a card saying it has nothing to show. */
export const CardEmpty = ({ children }: { children: ReactNode }) => (
  <p className="p-4 text-sm text-muted-foreground">{children}</p>
);
