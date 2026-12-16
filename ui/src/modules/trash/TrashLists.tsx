import { useQuery } from '@tanstack/react-query';
import { NavigationMenuLinkItem, Sidebar } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';
import { useAccess } from '~/lib/access.tsx';
import { orpc } from '~/orpc.ts';
import { TRASH_LISTS } from './kinds.ts';

/**
 * While a Trash list is open, the Trash's lists under it, each with how many it holds: posts,
 * pages, categories, tags and menu items.
 */
export const TrashLists = ({ websiteId }: { websiteId: string }) => {
  const t = useT();
  const { can } = useAccess();
  const counts = useQuery(orpc.trash.count.queryOptions({ input: { websiteId } })).data;

  return TRASH_LISTS.filter((list) => can(list.action)).map((list) => (
    <NavigationMenuLinkItem
      key={list.path}
      to={`/content/cms/${websiteId}/${list.path}`}
      icon={list.icon}
      name={t(list.name)}
      label={<span className="min-w-0 flex-1 truncate pl-4">{t(list.name)}</span>}
      action={
        counts &&
        counts[list.kind] > 0 && <Sidebar.MenuBadge>{counts[list.kind]}</Sidebar.MenuBadge>
      }
    />
  ));
};
