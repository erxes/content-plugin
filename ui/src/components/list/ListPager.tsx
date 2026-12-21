import {
  IconChevronLeft,
  IconChevronRight,
  IconChevronsLeft,
  IconChevronsRight,
} from '@tabler/icons-react';
import { Button } from 'erxes-ui';
import { Fragment, useCallback, useEffect, useRef } from 'react';
import { parseAsInteger, useQueryState } from 'nuqs';
import { useT } from '~/i18n/i18n.ts';

const PAGE_PARAM = 'page';

/**
 * The list's page, kept in the address (`?page=3`) so going back to the list finds the same page.
 * A change of `listKey` (the filter and search) starts the list again at page 1.
 */
export const usePageParam = (listKey: string) => {
  // Through nuqs, as the list bar's filter and search are: their updates and this one go out in one
  // queue, so starting again at page 1 never writes back a search that was just cleared.
  const [asked, setAsked] = useQueryState(
    PAGE_PARAM,
    parseAsInteger.withOptions({ history: 'replace' }),
  );

  const page = asked !== null && asked > 1 ? asked : 1;

  const setPage = useCallback((next: number) => void setAsked(next > 1 ? next : null), [setAsked]);

  const shownFor = useRef(listKey);

  // Another filter or search is another list: it starts at its first page.
  useEffect(() => {
    if (shownFor.current === listKey) return;

    shownFor.current = listKey;

    if (asked !== null) setPage(1);
  }, [listKey, asked, setPage]);

  return { page, setPage };
};

/** Page numbers shown side by side around the current one. */
const RUN = 5;

/**
 * The page numbers to show: the first, the last, and five in a row with the current one in the
 * middle, or at the end of the row near the first or last page. `gap` marks a number with pages
 * left out before it.
 */
export const pageNumbers = (page: number, pages: number) => {
  const start = Math.max(1, Math.min(page - Math.floor(RUN / 2), pages - RUN + 1));
  const run = Array.from({ length: Math.min(RUN, pages) }, (_, index) => start + index);
  const shown = [...new Set([1, ...run, pages])];

  return shown.map((number, index) => {
    const before = shown[index - 1];

    return { number, gap: before !== undefined && number - before > 1 };
  });
};

/**
 * Page buttons under a list loaded a page at a time: which rows show of how many, the page
 * numbers around the current one, and the first, previous, next and last page.
 */
export const ListPager = ({
  page,
  perPage,
  total,
  onPage,
}: {
  page: number;
  perPage: number;
  total: number;
  onPage: (page: number) => void;
}) => {
  const t = useT();
  const pages = Math.max(1, Math.ceil(total / perPage));

  if (total === 0) return null;

  const first = (Math.min(page, pages) - 1) * perPage + 1;
  const last = Math.min(first + perPage - 1, total);

  return (
    <nav
      aria-label={t('Pages')}
      className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t px-3 py-2"
    >
      <span className="text-sm text-muted-foreground">
        {t('{{first}}–{{last}} of {{total}}', { first, last, total })}
      </span>
      <div className="flex flex-wrap items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('First page')}
          disabled={page <= 1}
          onClick={() => onPage(1)}
        >
          <IconChevronsLeft />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('Previous page')}
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        >
          <IconChevronLeft />
        </Button>
        {pageNumbers(page, pages).map(({ number, gap }) => (
          <Fragment key={number}>
            {gap && <span className="px-1 text-sm text-muted-foreground">…</span>}
            <Button
              variant={number === page ? 'secondary' : 'ghost'}
              size="sm"
              aria-current={number === page ? 'page' : undefined}
              onClick={() => onPage(number)}
            >
              {number}
            </Button>
          </Fragment>
        ))}
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('Next page')}
          disabled={page >= pages}
          onClick={() => onPage(page + 1)}
        >
          <IconChevronRight />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('Last page')}
          disabled={page >= pages}
          onClick={() => onPage(pages)}
        >
          <IconChevronsRight />
        </Button>
      </div>
    </nav>
  );
};
