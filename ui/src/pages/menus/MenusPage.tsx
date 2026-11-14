import { IconExternalLink, IconMenu2, IconPlus } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Badge, Button, Spinner } from 'erxes-ui';
import { useState } from 'react';
import { ContentPage, PageSection } from '../../components/ContentPage.tsx';
import { type RowAction, RowMenu } from '../../components/RowMenu.tsx';
import { EmptyState } from '../../components/States.tsx';
import { TranslationsDialog } from '../../components/TranslationsDialog.tsx';
import { useAccess } from '../../lib/access.tsx';
import { useT } from '../../lib/i18n.ts';
import { groupMenus } from '../../lib/menus.ts';
import { useWebsite, websitePath } from '../../lib/website.ts';
import { orpc } from '../../orpc.ts';
import { type MenuItem, MenuDialog } from './MenuDialog.tsx';
import { useMenuRowActions } from './useMenuActions.ts';

type Open = { kind: 'edit'; item?: MenuItem; menu: string } | { kind: 'translate'; item: MenuItem };

const MenuRow = ({
  item,
  depth,
  actions,
}: {
  item: MenuItem;
  depth: number;
  actions?: RowAction[];
}) => {
  const t = useT();

  return (
    <li className="flex items-center gap-3 px-3 py-2">
      {actions && <RowMenu name={item.label} actions={actions} />}
      <span className="flex-1 font-medium" style={{ paddingLeft: `${depth * 1.25}rem` }}>
        {item.label}
      </span>
      {item.linkType !== 'url' && !item.linked ? (
        <Badge variant="destructive">{t('Target deleted')}</Badge>
      ) : (
        <span className="font-mono text-xs text-muted-foreground">{item.url}</span>
      )}
      {item.openInNewTab && <IconExternalLink className="size-4 text-muted-foreground" />}
    </li>
  );
};

/** `cms/:websiteId/menus`: every menu of the website, entries nested and ordered. */
export const MenusPage = () => {
  const t = useT();
  const { can } = useAccess();
  const { websiteId, website } = useWebsite();
  const [open, setOpen] = useState<Open>();
  const close = () => setOpen(undefined);
  const { data: items = [], isPending } = useQuery(
    orpc.menus.list.queryOptions({ input: { websiteId } }),
  );
  const rowActions = useMenuRowActions(items);
  const translatable = (website?.languages.length ?? 0) > 1;
  const actionsOf = (item: MenuItem) =>
    rowActions(item, {
      onEdit: () => setOpen({ kind: 'edit', item, menu: item.kind }),
      ...(translatable ? { onTranslate: () => setOpen({ kind: 'translate', item }) } : {}),
    });

  return (
    <ContentPage
      icon={IconMenu2}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Menus' },
      ]}
      className="flex flex-col gap-4 p-4"
      actions={
        can('website.manage') && (
          <Button onClick={() => setOpen({ kind: 'edit', menu: 'main' })}>
            <IconPlus />
            {t('New entry')}
          </Button>
        )
      }
    >
      {isPending && <Spinner className="m-6" />}
      {!isPending && !items.length && <EmptyState icon={IconMenu2} title={t('No menus yet')} />}
      {groupMenus(items).map((group) => (
        <PageSection key={group.kind} className="max-w-3xl" title={group.kind}>
          <ul className="divide-y text-sm">
            {group.items.map((item) => (
              <MenuRow
                key={item.id}
                item={item}
                depth={item.depth}
                actions={can('website.manage') ? actionsOf(item) : undefined}
              />
            ))}
          </ul>
        </PageSection>
      ))}
      {open?.kind === 'edit' && (
        <MenuDialog
          websiteId={websiteId}
          item={open.item}
          items={items}
          kind={open.menu}
          onClose={close}
        />
      )}
      {open?.kind === 'translate' && website && (
        <TranslationsDialog
          objectType="menu"
          objectId={open.item.id}
          website={website}
          onClose={close}
        />
      )}
    </ContentPage>
  );
};
