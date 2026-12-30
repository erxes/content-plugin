import { useQuery } from '@tanstack/react-query';
import { Skeleton } from 'erxes-ui';
import { Link } from 'react-router-dom';
import { OBJECT_LABELS } from '@/activity-log/activityText.ts';
import { useT } from '~/i18n/i18n.ts';
import { recordPath } from '~/lib/records.ts';
import type { Outputs } from '~/lib/types.ts';
import { websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';

type Use = Outputs['files']['uses']['uses'][number];

/** Where each record that holds a file is changed. */
const PATHS: Record<Use['objectType'], (use: Use) => string> = {
  post: (use) => websitePath(use.websiteId, `posts/detail/${use.objectId}`),
  page: (use) => websitePath(use.websiteId, `pages/detail/${use.objectId}`),
  banner: (use) => websitePath(use.websiteId, `banners/detail/${use.objectId}`),
  website: (use) => websitePath(use.websiteId, 'settings'),
  category: (use) => recordPath('category')(use.objectId),
  tag: (use) => recordPath('tag')(use.objectId),
  menu: (use) => recordPath('menu')(use.objectId),
};

/** What uses the file, each a link to it; what the member may not see is only counted. */
export const UsedIn = ({ fileId, websiteId }: { fileId: string; websiteId: string }) => {
  const t = useT();
  const query = useQuery(orpc.files.uses.queryOptions({ input: { id: fileId } }));

  if (query.isPending) return <Skeleton className="mx-2 h-7" />;

  if (query.isError) return <p className="px-2 text-xs text-destructive">{query.error.message}</p>;

  const { uses, totalCount } = query.data;
  const hidden = totalCount - uses.length;

  if (!totalCount) {
    return <p className="px-2 py-1 text-xs text-muted-foreground">{t('Nothing uses it yet.')}</p>;
  }

  return (
    <ul className="flex flex-col">
      {uses.map((use) => (
        <li key={`${use.objectType}-${use.objectId}`}>
          <Link
            to={PATHS[use.objectType](use)}
            className="flex min-h-7 items-center gap-2 rounded-md px-2 text-sm hover:bg-accent"
          >
            <span className="min-w-0 flex-1 truncate">{use.objectName || t('Untitled')}</span>
            <span className="shrink-0 text-xs text-muted-foreground">
              {[
                t(OBJECT_LABELS[use.objectType]),
                use.websiteId !== websiteId && use.websiteName,
                use.trashed && t('In the trash'),
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </Link>
        </li>
      ))}
      {hidden > 0 && (
        <li className="px-2 py-1 text-xs text-muted-foreground">
          {t('And {{total}} more that you cannot see here', { total: hidden })}
        </li>
      )}
    </ul>
  );
};
