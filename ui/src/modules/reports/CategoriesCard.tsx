import { cn, Table } from 'erxes-ui';
import { Link } from 'react-router-dom';
import { useT } from '~/i18n/i18n.ts';
import { websitePath } from '~/lib/website.ts';
import { CardEmpty } from './DashboardCard.tsx';
import { searchOf } from './period.ts';
import { type CardReport, NO_CATEGORY, PeriodCard, type ReportSource } from './PeriodCard.tsx';
import { useCardPeriod } from './PeriodPicker.tsx';
import { Figure, ReportTable } from './ReportCards.tsx';
import { categoriesSheet } from './reportSheets.ts';
import { cardBook } from './workbooks.ts';

/** Each category's figures; its name opens its own report, on the card's days. */
const CategoriesTable = ({
  source: { websiteId, authorId },
  categories,
}: {
  source: ReportSource;
  categories: CardReport['data']['categories'];
}) => {
  const t = useT();
  const search = searchOf(useCardPeriod('categories'));
  const reports = authorId ? `reports/writers/${authorId}` : 'reports/posts';

  if (!categories.length) return <CardEmpty>{t('No categories in this period.')}</CardEmpty>;

  return (
    <div className="max-h-96 overflow-y-auto">
      <ReportTable columns={[t('Category'), t('Published'), t('Views')]}>
        {categories.map(({ id, name, published, views }) => (
          <Table.Row key={id ?? NO_CATEGORY}>
            <Table.Cell className="max-w-0">
              <Link
                to={`${websitePath(websiteId, `${reports}/categories/${id ?? NO_CATEGORY}`)}${search}`}
                title={name ?? undefined}
                className={cn(
                  'block truncate px-2 hover:underline',
                  !name && 'text-muted-foreground',
                )}
              >
                {name ?? t('No category')}
              </Link>
            </Table.Cell>
            <Figure value={published} />
            <Figure value={views} />
          </Table.Row>
        ))}
      </ReportTable>
    </div>
  );
};

/** Each category's posts going live and views in the card's days, and the posts in none. */
export const CategoriesCard = ({ source }: { source: ReportSource }) => {
  const t = useT();

  return (
    <PeriodCard
      card="categories"
      title={t('Categories')}
      source={source}
      countsViews
      exportAs={({ data }) => cardBook((text) => categoriesSheet(data.categories, text))}
    >
      {({ data }) => <CategoriesTable source={source} categories={data.categories} />}
    </PeriodCard>
  );
};
