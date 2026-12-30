import { IconFolderSymlink, IconTrash } from '@tabler/icons-react';
import { Button, DropdownMenu, Separator } from 'erxes-ui';
import { ActionBar } from '~/components/list/SelectionBar.tsx';
import { useT } from '~/i18n/i18n.ts';
import { categoryOptions } from '~/lib/categoryTree.ts';
import type { LibraryFile } from '~/lib/types.ts';
import { useFolders } from './files.ts';
import { useFileActions } from './useFileActions.ts';

/** What can be done with the selected files: move them to a folder, or delete them. */
export const MediaActions = ({
  websiteId,
  files,
  onClear,
}: {
  websiteId: string;
  files: LibraryFile[];
  onClear: () => void;
}) => {
  const t = useT();
  const folders = useFolders(websiteId);
  const { move, remove } = useFileActions();
  const ids = files.map((file) => file.id);
  const moveTo = (folderId: string | null) => void move(ids, folderId).then(onClear);

  return (
    <ActionBar
      ids={ids}
      onClear={onClear}
      actions={[{ label: 'Delete', icon: IconTrash, destructive: true, run: () => remove(files) }]}
    >
      {folders.length > 0 && (
        <>
          <Separator.Inline />
          <DropdownMenu>
            <DropdownMenu.Trigger render={<Button variant="secondary" />}>
              <IconFolderSymlink />
              {t('Move to folder')}
            </DropdownMenu.Trigger>
            <DropdownMenu.Content side="top" className="max-h-80 overflow-y-auto">
              <DropdownMenu.Item onClick={() => moveTo(null)}>{t('No folder')}</DropdownMenu.Item>
              {categoryOptions(folders).map((folder) => (
                <DropdownMenu.Item key={folder.value} onClick={() => moveTo(folder.value)}>
                  {folder.label}
                </DropdownMenu.Item>
              ))}
            </DropdownMenu.Content>
          </DropdownMenu>
        </>
      )}
    </ActionBar>
  );
};
