import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react';
import { Button } from 'erxes-ui';
import { Fragment, useCallback, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useT } from '~/i18n/i18n.ts';

const PAGE_PARAM = 'page';

/**
 * The list's page, kept in the address (`?page=3`) so going back to the list finds the same page.
 * A change of `listKey` (the filter and search) starts the list again at page 1.
 */
export const usePageParam = (listKey: string) => {
  const [params, setParams] = useSearchParams();
  const asked = Number(params.get(PAGE_PARAM));
  const page = Number.isInteger(asked) && asked > 1 ? asked : 1;

  const setPage = useCallback(
    (next: number) =>
      setParams(
        (current) => {
          const after = new URLSearchParams(current);

          if (next > 1) after.set(PAGE_PARAM, String(next));
          else after.delete(PAGE_PARAM);

          return after;
        },
        { replace: true },
      ),
    [setParams],
  );

  const shownFor = useRef(listKey);

  // Another filter or search is another list: it starts at its first page.
  useEffect(() => {
    if (shownFor.current === listKey) return;

    shownFor.current = listKey;
    setPage(1);
  }, [listKey, setPage]);

  return { page, setPage };
};

/**
 * The page numbers to show: the first, the last, and the current one with its neighbours; `gap`
 * marks a number with pages left out before it.
 */
const pageNumbers = (page: number, pages: number) => {
  const shown = [...new Set([1, page - 1, page, page + 1, pages])]
    .filter((number) => number >= 1 && number <= pages)
    .toSorted((a, b) => a - b);

  return shown.map((number, index) => {
    const before = shown[index - 1];

    return { number, gap: before !== undefined && number - before > 1 };
  });
};

/**
 * Page buttons under a list loaded a page at a time: which rows show of how many, the page
 * numbers around the current one, and the previous and next page.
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
      <div className="flex items-center gap-1">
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
      </div>
    </nav>
  );
};
