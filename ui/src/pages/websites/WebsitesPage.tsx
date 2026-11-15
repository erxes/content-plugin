import { IconLock, IconPlus, IconSettings, IconWorld } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Badge, Button, type RecordTableColumnDef, RecordTableInlineCell } from 'erxes-ui';
import { useNavigate } from 'react-router-dom';
import { ContentPage } from '../../components/ContentPage.tsx';
import { useSheetParam } from '../../components/FormSheet.tsx';
import { NameCell } from '../../components/list/cells.tsx';
import { ListFilter, matchesSearch, useSearchParam } from '../../components/list/ListFilter.tsx';
import { RecordList } from '../../components/list/RecordList.tsx';
import { moreColumn } from '../../components/list/RowMenu.tsx';
import { useAccess } from '../../lib/access.tsx';
import { languageName } from '../../lib/format.ts';
import { useT } from '../../lib/i18n.ts';
import type { WebsiteSummary } from '../../lib/types.ts';
import { websitePath } from '../../lib/website.ts';
import { orpc } from '../../orpc.ts';
import { NewWebsiteSheet } from './NewWebsiteSheet.tsx';

const WebsiteName = ({ website }: { website: WebsiteSummary }) => {
  const t = useT();

  if (!website.canOpen) {
    return (
      <span
        className="flex items-center gap-2 truncate px-2 text-muted-foreground"
        title={t('Only assigned members can open this website')}
      >
        <IconLock className="size-4 shrink-0" aria-label={t('Locked')} />
        <span className="truncate">{website.name}</span>
      </span>
    );
  }

  return (
    <NameCell to={websitePath(website.id, 'posts')}>
      <span className="truncate">{website.name}</span>
    </NameCell>
  );
};

const useWebsiteColumns = (): RecordTableColumnDef<WebsiteSummary>[] => {
  const t = useT();
  const navigate = useNavigate();
  const { can } = useAccess();

  return [
    moreColumn<WebsiteSummary>((website) => ({
      name: website.name,
      actions:
        website.canOpen && can('website.manage')
          ? [
              {
                label: 'Settings',
                icon: IconSettings,
                onClick: () => void navigate(websitePath(website.id, 'settings')),
              },
            ]
          : [],
    })),
    {
      id: 'name',
      header: t('Name'),
      size: 280,
      cell: ({ row }) => <WebsiteName website={row.original} />,
    },
    {
      id: 'domain',
      header: t('Domain'),
      size: 240,
      cell: ({ row }) => (
        <span className="truncate px-2">{row.original.domain || t('No domain')}</span>
      ),
    },
    {
      id: 'languages',
      header: t('Languages'),
      size: 240,
      cell: ({ row }) => (
        <RecordTableInlineCell>
          {row.original.languages.map((code) => (
            <Badge key={code} variant={code === row.original.language ? 'info' : 'secondary'}>
              {t(languageName(code))}
            </Badge>
          ))}
        </RecordTableInlineCell>
      ),
    },
  ];
};

/** `/content/cms`: every website in the organisation. */
export const WebsitesPage = () => {
  const t = useT();
  const { can } = useAccess();
  const search = useSearchParam();
  const create = useSheetParam('website');
  const { data = [], isPending, error } = useQuery(orpc.websites.list.queryOptions());
  const websites = data.filter((website) => matchesSearch(search, website.name, website.domain));
  const columns = useWebsiteColumns();

  return (
    <ContentPage
      icon={IconWorld}
      crumbs={[{ label: 'Websites' }]}
      filters={<ListFilter id="websites" fields={[]} />}
      actions={
        can('website.manage') && (
          <Button onClick={() => create.open()}>
            <IconPlus />
            {t('New website')}
          </Button>
        )
      }
    >
      <RecordList
        tableId="websites"
        columns={columns}
        rows={websites}
        loading={isPending}
        error={error}
        {...(data.length
          ? { empty: 'No websites found' }
          : {
              empty: 'No websites yet',
              emptyHint: 'Create a website to write its posts and pages.',
            })}
      />
      <NewWebsiteSheet open={create.isNew} onClose={create.close} />
    </ContentPage>
  );
};
