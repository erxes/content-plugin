import { IconTrash } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { useMatch } from 'react-router-dom';
import { NavSection, NavSubLink } from '~/components/NavSection.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useAccess } from '~/lib/access.tsx';
import { orpc } from '~/orpc.ts';
import { TRASH_LISTS } from './kinds.ts';

/**
 * The Trash in the sidebar, with its lists under it, each with how many it holds: posts, pages,
 * categories, tags and menu items. It opens on its posts; while its lists show, they say which is
 * open, so the Trash itself lights up only while folded.
 */
export const TrashNav = ({ websiteId }: { websiteId: string }) => {
  const t = useT();
  const { can } = useAccess();
  const inTrash = useMatch('/content/cms/:websiteId/trash/*') !== null;
  const counts = useQuery(orpc.trash.count.queryOptions({ input: { websiteId } })).data;

  return (
    <NavSection
      to={`/content/cms/${websiteId}/trash/posts`}
      icon={IconTrash}
      name={t('Trash')}
      isActive="whenFolded"
      inSection={inTrash}
    >
      {TRASH_LISTS.filter((list) => can(list.action)).map((list) => (
        <NavSubLink
          key={list.path}
          to={`/content/cms/${websiteId}/${list.path}`}
          icon={list.icon}
          name={t(list.name)}
          count={counts?.[list.kind] ?? 0}
        />
      ))}
    </NavSection>
  );
};
