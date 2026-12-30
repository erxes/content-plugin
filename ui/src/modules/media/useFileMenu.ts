import { IconDownload, IconTrash } from '@tabler/icons-react';
import { readImage } from 'erxes-ui';
import type { RowAction } from '~/components/list/RowMenu.tsx';
import type { LibraryFile } from '~/lib/types.ts';
import { useCanChange } from './files.ts';
import { useFileActions } from './useFileActions.ts';

/** What the member can do with one file, besides opening it. */
export const useFileMenu = () => {
  const canChange = useCanChange();
  const { remove } = useFileActions();

  return (file: LibraryFile): RowAction[] => [
    {
      label: 'Download',
      icon: IconDownload,
      onClick: () => window.open(`${readImage(file.url)}?download=1`, '_blank', 'noopener'),
    },
    ...(canChange(file)
      ? [
          {
            label: 'Delete',
            icon: IconTrash,
            destructive: true,
            onClick: () => void remove([file]),
          },
        ]
      : []),
  ];
};
