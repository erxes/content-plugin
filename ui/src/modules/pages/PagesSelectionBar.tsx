import { IconHierarchy, IconSend, IconToggleLeft, IconTrash } from '@tabler/icons-react';
import { useMutation } from '@tanstack/react-query';
import { useToast } from 'erxes-ui';
import { useSelectedRows } from '~/components/list/ListTable.tsx';
import { BulkTermPicker } from '~/components/list/BulkTermPicker.tsx';
import { SelectionBar } from '~/components/list/SelectionBar.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useAccess } from '~/lib/access.tsx';
import { useCrud } from '~/lib/useCrud.ts';
import { orpc } from '~/orpc.ts';

/** Publish, unpublish, move under another page or delete the selected pages. */
export const PagesSelectionBar = ({
  websiteId,
  pages,
}: {
  websiteId: string;
  pages: { id: string }[];
}) => {
  const t = useT();
  const { can } = useAccess();
  const { toast } = useToast();
  const ids = useSelectedRows(pages).map((page) => page.id);
  const crud = useCrud(orpc.pages.key());
  const update = useMutation(orpc.pages.updateMany.mutationOptions(crud));
  const removeMany = useMutation(orpc.pages.removeMany.mutationOptions(crud));

  if (!can('website.manage')) return null;

  // The Trash gives them back for 30 days, so moving them there asks nothing.
  const remove = async (selected: string[]) => {
    const { deletedCount } = await removeMany.mutateAsync({ ids: selected });

    toast({ title: t('Moved {{total}} pages to the trash', { total: deletedCount }) });
  };

  return (
    <SelectionBar
      ids={ids}
      actions={[
        {
          label: 'Publish',
          icon: IconSend,
          run: (selected) => update.mutateAsync({ ids: selected, status: 'published' }),
        },
        {
          label: 'Move to draft',
          icon: IconToggleLeft,
          run: (selected) => update.mutateAsync({ ids: selected, status: 'draft' }),
        },
        { label: 'Move to trash', icon: IconTrash, run: remove, destructive: true },
      ]}
    >
      {/* The API refuses a page under itself or under one below it. */}
      <BulkTermPicker
        websiteId={websiteId}
        kind="page"
        icon={IconHierarchy}
        label="Parent"
        noneLabel="No parent"
        exclude={ids}
        onChange={([parentId]) => update.mutate({ ids, parentId: parentId ?? null })}
      />
    </SelectionBar>
  );
};
