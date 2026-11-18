import {
  IconCalendar,
  IconInfoCircle,
  IconLanguage,
  IconLetterCase,
  IconLock,
  IconPlus,
  IconUser,
  IconWorld,
  IconWorldWww,
} from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import {
  Badge,
  Button,
  type RecordTableColumnDef,
  RecordTableInlineCell,
  useOpenRecord,
  useListFilterParams,
} from 'erxes-ui';
import { ContentPage } from '~/components/ContentPage.tsx';
import { head, NameCell } from '~/components/list/cells.tsx';
import { ListBar, type ListField } from '~/components/list/ListBar.tsx';
import { ListTable } from '~/components/list/ListTable.tsx';
import { type Menu, MORE_COLUMN } from '~/components/list/RowMenu.tsx';
import { useAccess } from '~/lib/access.tsx';
import { LANGUAGE_NAMES, languageName } from '~/lib/format.ts';
import { useT } from '~/i18n/i18n.ts';
import { WEBSITE_TYPE } from '~/lib/records.ts';
import type { WebsiteSummary } from '~/lib/types.ts';
import { websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { useWebsiteActions } from './WebsitePanel.tsx';

const LANGUAGE_OPTIONS = Object.entries(LANGUAGE_NAMES).map(([value, label]) => ({ value, label }));

/** What the bar narrows websites by; the API applies each (`websites.list`). */
const FIELDS: ListField[] = [
  { path: 'subject.name', label: 'Name', type: 'text', icon: IconLetterCase },
  { path: 'subject.domain', label: 'Domain', type: 'text', icon: IconWorldWww },
  {
    path: 'subject.language',
    label: 'Default language',
    type: 'select',
    icon: IconLanguage,
    options: LANGUAGE_OPTIONS,
  },
  {
    path: 'subject.languages',
    label: 'Languages',
    type: 'select',
    icon: IconLanguage,
    options: LANGUAGE_OPTIONS,
  },
  { path: 'subject.createdBy', label: 'Created by', type: 'member', icon: IconUser },
  { path: 'subject.createdAt', label: 'Created', type: 'date', icon: IconCalendar },
];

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

const useWebsiteColumns = (): {
  columns: RecordTableColumnDef<WebsiteSummary>[];
  rowMenu: (row: WebsiteSummary) => Menu;
} => {
  const t = useT();
  const { open } = useOpenRecord();
  const actions = useWebsiteActions();

  return {
    rowMenu: (website) => ({
      name: website.name,
      actions: website.canOpen
        ? [
            {
              label: 'Details',
              icon: IconInfoCircle,
              onClick: () => open({ contentType: WEBSITE_TYPE, contentId: website.id }),
            },
            ...actions(website),
          ]
        : [],
    }),
    columns: [
      MORE_COLUMN,
      {
        id: 'name',
        header: head(IconLetterCase, 'Name'),
        size: 280,
        cell: ({ row }) => <WebsiteName website={row.original} />,
      },
      {
        id: 'domain',
        header: head(IconWorldWww, 'Domain'),
        size: 240,
        cell: ({ row }) => (
          <span className="truncate px-2">{row.original.domain || t('No domain')}</span>
        ),
      },
      {
        id: 'languages',
        header: head(IconLanguage, 'Languages'),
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
    ],
  };
};

/** `/content/cms`: every website in the organisation, under core's list bar. */
export const WebsitesPage = () => {
  const t = useT();
  const { can } = useAccess();
  const { openNew } = useOpenRecord();
  const { filter, search } = useListFilterParams();

  const {
    data = [],
    isPending,
    error,
  } = useQuery(orpc.websites.list.queryOptions({ input: { search, filter } }));

  const { columns, rowMenu } = useWebsiteColumns();
  const add = () => openNew(WEBSITE_TYPE);

  return (
    <ContentPage
      icon={IconWorld}
      crumbs={[{ label: 'Websites' }]}
      filters={
        <ListBar
          id="websites"
          allLabel="All websites"
          fields={FIELDS}
          total={isPending ? undefined : data.length}
        />
      }
      actions={
        can('website.manage') && (
          <Button onClick={add}>
            <IconPlus />
            {t('New website')}
          </Button>
        )
      }
    >
      <ListTable
        tableId="websites"
        columns={columns}
        rowMenu={rowMenu}
        rows={data}
        loading={isPending}
        error={error}
        empty={{
          icon: IconWorld,
          title: 'No websites yet',
          description: 'Create a website to write its posts and pages.',
          action: can('website.manage') && { label: 'New website', icon: IconPlus, onClick: add },
        }}
      />
    </ContentPage>
  );
};
