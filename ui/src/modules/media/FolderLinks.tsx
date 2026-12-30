import { IconFolder, IconFolderShare } from '@tabler/icons-react';
import { Link } from 'react-router-dom';
import { useT } from '~/i18n/i18n.ts';
import { websitePath } from '~/lib/website.ts';
import type { Folder } from './files.ts';

/** A folder's icon: a shared one says so. */
export const folderIcon = ({ shared }: Pick<Folder, 'shared'>) =>
  shared ? IconFolderShare : IconFolder;

/** The folders right in one, or at the top, each a link into it. */
export const FolderLinks = ({ websiteId, folders }: { websiteId: string; folders: Folder[] }) => {
  const t = useT();

  if (!folders.length) return null;

  return (
    <nav aria-label={t('Folders')}>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
        {folders.map((folder) => {
          const FolderIcon = folderIcon(folder);

          return (
            <li key={folder.id}>
              <Link
                to={websitePath(websiteId, `media/${folder.id}`)}
                className="flex h-10 items-center gap-2 rounded-md border px-3 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
              >
                <FolderIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate font-medium">{folder.name}</span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {folder.fileCount}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};
