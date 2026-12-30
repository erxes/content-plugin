import { orpc as coreOrpc } from '@erxes/core-contract/client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';
import { FILE_TYPE } from '~/lib/records.ts';
import type { LibraryFile } from '~/lib/types.ts';
import { useCrud, useRemoveOptions } from '~/lib/useCrud.ts';
import { orpc } from '~/orpc.ts';

/** Moving library files between folders, and deleting them for good. */
export const useFileActions = () => {
  const t = useT();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const crud = useCrud(orpc.files.key());
  const usage = useMutation(orpc.files.usage.mutationOptions({ onError: crud.onError }));
  const moveMany = useMutation(orpc.files.move.mutationOptions(crud));

  const removeMany = useMutation(
    orpc.files.remove.mutationOptions(useRemoveOptions(orpc.files.key(), FILE_TYPE)),
  );

  const recount = () => queryClient.invalidateQueries({ queryKey: orpc.fileFolders.key() });

  /** Core lets the uploader or an admin delete the bytes; it says who can when it refuses. */
  const deleteStored = async (fileIds: string[]) => {
    const deleted = await Promise.allSettled(
      fileIds.map((id) => coreOrpc.files.remove.call({ id })),
    );

    if (deleted.every((each) => each.status === 'fulfilled')) return;

    toast({
      title: t('Taken out of the library'),
      description: t('Only its uploader or an admin can delete the stored file itself.'),
    });
  };

  return {
    move: async (ids: string[], folderId: string | null) => {
      await moveMany.mutateAsync({ ids, folderId });
      await recount();
    },
    /** Asks first, saying how many are in use: a file has no Trash. */
    remove: async (files: Pick<LibraryFile, 'id' | 'name'>[]) => {
      const ids = files.map((file) => file.id);
      const [first] = files;

      if (!first) return;

      const { inUse } = await usage.mutateAsync({ ids });

      await crud.confirmDelete(
        files.length === 1 ? first.name : t('{{total}} files', { total: files.length }),
        inUse
          ? t(
              'In use: {{total}}. Posts and pages that show them will have a gap. This cannot be undone.',
              { total: inUse },
            )
          : 'Nothing uses it. This cannot be undone.',
      );

      const { fileIds } = await removeMany.mutateAsync({ ids, evenUsed: inUse > 0 });

      await Promise.all([deleteStored(fileIds), recount()]);
    },
  };
};
