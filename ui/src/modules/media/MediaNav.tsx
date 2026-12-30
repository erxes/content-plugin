import { IconFolderPlus, IconPhoto } from '@tabler/icons-react';
import { Sidebar, useOpenRecord } from 'erxes-ui';
import { useLocation } from 'react-router-dom';
import { NavSection, NavSubLink, useOnPath } from '~/components/NavSection.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useAccess } from '~/lib/access.tsx';
import { FILE_FOLDER_TYPE } from '~/lib/records.ts';
import { websitePath } from '~/lib/website.ts';
import { type Folder, folderPath, useFolders } from './files.ts';
import { folderIcon } from './FolderLinks.tsx';

/** The folders in one, or at the top; the ones on the way to the open folder show theirs too. */
const FolderTree = ({
  folders,
  parentId,
  open,
  base,
}: {
  folders: Folder[];
  parentId: string | null;
  open: ReadonlySet<string>;
  base: string;
}) =>
  folders
    .filter((folder) => folder.parentId === parentId)
    .map((folder) => (
      <NavSubLink
        key={folder.id}
        to={`${base}/${folder.id}`}
        icon={folderIcon(folder)}
        name={folder.name}
      >
        {open.has(folder.id) && folders.some((each) => each.parentId === folder.id) && (
          <Sidebar.Sub>
            <FolderTree folders={folders} parentId={folder.id} open={open} base={base} />
          </Sidebar.Sub>
        )}
      </NavSubLink>
    ));

/** Media in the sidebar, each folder of the website's library under it, then New folder. */
export const MediaNav = ({ websiteId }: { websiteId: string }) => {
  const t = useT();
  const { can } = useAccess();
  const { openNew } = useOpenRecord();
  const base = websitePath(websiteId, 'media');
  const folders = useFolders(websiteId);
  const manages = can('file.manage');
  const { pathname } = useLocation();
  const isActive = pathname === base;
  const opened = folderPath(folders, pathname.slice(base.length + 1));
  const inSection = useOnPath(base);

  return (
    <NavSection
      to={base}
      icon={IconPhoto}
      name={t('Media')}
      isActive={isActive}
      inSection={inSection}
    >
      <FolderTree
        folders={folders}
        parentId={null}
        open={new Set(opened.map((folder) => folder.id))}
        base={base}
      />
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
