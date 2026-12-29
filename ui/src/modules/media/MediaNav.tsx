import { IconFolder, IconFolderPlus, IconPhoto } from '@tabler/icons-react';
import { Sidebar, useOpenRecord } from 'erxes-ui';
import { useLocation } from 'react-router-dom';
import { NavSection, NavSubLink, useOnPath } from '~/components/NavSection.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useAccess } from '~/lib/access.tsx';
import { FILE_FOLDER_TYPE } from '~/lib/records.ts';
import { websitePath } from '~/lib/website.ts';
import { useFolders } from './files.ts';

/** Media in the sidebar, each folder of the website's library under it, then New folder. */
export const MediaNav = ({ websiteId }: { websiteId: string }) => {
  const t = useT();
  const { can } = useAccess();
  const { openNew } = useOpenRecord();
  const base = websitePath(websiteId, 'media');
  const folders = useFolders(websiteId);
  const manages = can('file.manage');
  const isActive = useLocation().pathname === base;
  const inSection = useOnPath(base);

  return (
    <NavSection
      to={base}
      icon={IconPhoto}
      name={t('Media')}
      isActive={isActive}
      inSection={inSection}
    >
      {folders.map((folder) => (
        <NavSubLink
          key={folder.id}
          to={`${base}/${folder.id}`}
          icon={IconFolder}
          name={folder.name}
        />
      ))}
      {manages && (
        <Sidebar.SubItem>
          <Sidebar.SubButton
            render={
              <button
                type="button"
                aria-label={t('New folder')}
                onClick={() => openNew(FILE_FOLDER_TYPE, { websiteId })}
              />
            }
          >
            <IconFolderPlus />
            <span className="min-w-0 flex-1 truncate text-left">{t('New folder')}</span>
          </Sidebar.SubButton>
        </Sidebar.SubItem>
      )}
    </NavSection>
  );
};
