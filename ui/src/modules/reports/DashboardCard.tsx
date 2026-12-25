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
  range,
}: {
  /** Already translated. */
  title: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  /** What the card's own export writes: its sheet. */
  exportAs?: Workbook;
  /** The days the card covers, for its export's heading, when they are its own. */
  range?: { from?: Date; to?: Date };
}) => (
  <section className={cn('rounded-lg border bg-background', className)}>
    <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b px-4 py-3">
      <h2 className="text-sm font-semibold">{title}</h2>
      {(actions || exportAs) && (
        <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
          {actions}
          {exportAs && (
            <ExportButton title={title} card={title} workbook={() => exportAs} range={range} />
          )}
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
