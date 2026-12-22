import { cn, Table, useFormat } from 'erxes-ui';
import type { ReactNode } from 'react';
import { useT } from '~/i18n/i18n.ts';
import { CardEmpty, DashboardCard } from './DashboardCard.tsx';
import { categoriesSheet, type Reports } from './reportSheets.ts';
import { cardBook } from './workbooks.ts';

/**
 * A report's table: the name column, then the figures, right aligned. On a phone the figures
 * narrow and the name keeps room to read; past that the table scrolls sideways.
 */
const ReportTable = ({ columns, children }: { columns: string[]; children: ReactNode }) => (
  <Table>
    <Table.Header>
      <Table.Row>
        {columns.map((column, index) => (
          <Table.Head key={column} className={index ? 'w-20 text-right sm:w-24' : 'min-w-32'}>
            {column}
          </Table.Head>
        ))}
      </Table.Row>
    </Table.Header>
    <Table.Body>{children}</Table.Body>
  </Table>
);

/** A figure's cell: the number right aligned, clear of the cell's edges as the heading is. */
export const Figure = ({ value }: { value: number }) => {
  const format = useFormat();

  return (
    <Table.Cell className="text-right">
      <span className="block px-2 tabular-nums">{format.number(value)}</span>
    </Table.Cell>
  );
};

/**
 * Each category's posts going live and views in the period, and the posts in none. A long list
 * scrolls inside the card, so the card stays as tall as the one beside it.
 */
export const CategoriesCard = ({
  categories,
  className,
}: {
  categories: Reports['categories'];
  className?: string;
}) => {
  const t = useT();

  return (
    <DashboardCard
      title={t('Categories')}
      className={cn('flex flex-col', className)}
      exportAs={cardBook((text) => categoriesSheet(categories, text))}
    >
      {categories.length ? (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <ReportTable columns={[t('Category'), t('Published'), t('Views')]}>
            {categories.map((category) => (
              <Table.Row key={category.id ?? 'none'}>
                <Table.Cell>
                  <span
                    className={
                      category.name
                        ? 'block truncate px-2'
                        : 'block truncate px-2 text-muted-foreground'
                    }
                  >
                    {category.name ?? t('No category')}
                  </span>
                </Table.Cell>
                <Figure value={category.published} />
                <Figure value={category.views} />
              </Table.Row>
            ))}
          </ReportTable>
        </div>
      ) : (
        <CardEmpty>{t('No categories in this period.')}</CardEmpty>
      )}
    </DashboardCard>
  );
};
