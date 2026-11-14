import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react';
import { Button } from 'erxes-ui';
import { useT } from '../lib/i18n.ts';

/** Previous and next under a paged list, with where the reader is. */
export const Pager = ({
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

  if (total <= perPage) return null;

  return (
    <div className="flex items-center justify-end gap-2 border-t px-3 py-2 text-sm">
      <span className="text-muted-foreground tabular-nums">
        {t('Page {{page}} of {{pages}}', { page, pages })}
      </span>
      <Button
        variant="outline"
        size="icon"
        aria-label={t('Previous page')}
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
      >
        <IconChevronLeft />
      </Button>
      <Button
        variant="outline"
        size="icon"
        aria-label={t('Next page')}
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
      >
        <IconChevronRight />
      </Button>
    </div>
  );
};
