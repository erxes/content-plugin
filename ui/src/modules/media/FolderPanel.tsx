import { IconLetterCase, IconTrash } from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Input, type TRecordDraftProps, type TRecordSlotProps } from 'erxes-ui';
import { useNavigate } from 'react-router-dom';
import { FormRow } from '~/components/FormRow.tsx';
import { MoreMenu, type RowAction } from '~/components/list/RowMenu.tsx';
import {
  DetailForm,
  draftWebsiteId,
  Loaded,
  NoWebsite,
  PanelTitle,
  useResetKey,
} from '~/components/Panel.tsx';
import { RecordForm } from '~/components/RecordForm.tsx';
import { useAccess } from '~/lib/access.tsx';
import { textOf } from '~/lib/format.ts';
import { FILE_FOLDER_TYPE } from '~/lib/records.ts';
import type { Outputs } from '~/lib/types.ts';
import { savingOf, useCrud, useRemoveOptions } from '~/lib/useCrud.ts';
import { websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';

type Folder = Outputs['fileFolders']['get'];

/** The folder the panel shows; its slots share this one query. */
const useFolder = (id: string) => useQuery(orpc.fileFolders.get.queryOptions({ input: { id } }));

/** A new folder (`folder` undefined) or another name for one. */
const FolderForm = ({
  websiteId,
  folder,
  onSaved,
  onCancel,
}: {
  websiteId: string;
  folder?: Folder;
  onSaved?: (id: string) => void;
  onCancel: () => void;
}) => {
  const { can } = useAccess();
  const done = useCrud(orpc.fileFolders.key()).saveOptions(onSaved);
  const create = useMutation(orpc.fileFolders.create.mutationOptions(done));
  const update = useMutation(orpc.fileFolders.update.mutationOptions(done));

  const save = (form: FormData) => {
    const name = textOf(form.get('name'));

    if (folder) update.mutate({ id: folder.id, name });
    else create.mutate({ websiteId, name });
  };

  return (
    <RecordForm
      busy={savingOf(create, update)}
      readOnly={!can('file.manage')}
      saveLabel={folder ? undefined : 'Create folder'}
      onSubmit={save}
      onCancel={onCancel}
    >
      <FormRow id="folder-name" label="Name" icon={IconLetterCase} required>
        <Input id="folder-name" name="name" required maxLength={200} defaultValue={folder?.name} />
      </FormRow>
    </RecordForm>
  );
};

export const FolderNew = (props: TRecordDraftProps) => {
  const websiteId = draftWebsiteId(props);

  if (!websiteId) return <NoWebsite />;

  return <FolderForm websiteId={websiteId} onSaved={props.onCreated} onCancel={props.onCancel} />;
};

export const FolderTitle = ({ contentId }: TRecordSlotProps) => (
  <PanelTitle query={useFolder(contentId)} title={(folder) => folder.name} />
);

/** Delete, after asking: the library shows next, with the folder's files still in it. */
const useFolderActions = () => {
  const { can } = useAccess();
  const navigate = useNavigate();
  const crud = useCrud(orpc.fileFolders.key());

  const remove = useMutation(
    orpc.fileFolders.remove.mutationOptions(
      useRemoveOptions(orpc.fileFolders.key(), FILE_FOLDER_TYPE),
    ),
  );

  return (folder: Folder): RowAction[] =>
    can('file.manage')
      ? [
          {
            label: 'Delete',
            icon: IconTrash,
            destructive: true,
            onClick: () =>
              void crud
                .confirmDelete(folder.name, 'Its files stay in the library.')
                .then(() =>
                  remove.mutate(
                    { id: folder.id },
                    { onSuccess: () => void navigate(websitePath(folder.websiteId, 'media')) },
                  ),
                ),
          },
        ]
      : [];
};

export const FolderActions = ({ contentId }: TRecordSlotProps) => {
  const folder = useFolder(contentId).data;
  const actions = useFolderActions();

  return folder ? <MoreMenu ghost actions={actions(folder)} /> : null;
};

const FolderFields = ({ folder }: { folder: Folder }) => {
  const reset = useResetKey(folder.updatedAt);

  return (
    <DetailForm>
      <FolderForm
        key={reset.key}
        websiteId={folder.websiteId}
        folder={folder}
        onCancel={reset.reset}
      />
    </DetailForm>
  );
};

export const FolderDetail = ({ contentId }: TRecordSlotProps) => (
  <Loaded query={useFolder(contentId)}>{(folder) => <FolderFields folder={folder} />}</Loaded>
);
