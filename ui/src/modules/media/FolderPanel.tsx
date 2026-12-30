import { IconLetterCase, IconTrash, IconUsersGroup } from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Input, Switch, type TRecordDraftProps, type TRecordSlotProps } from 'erxes-ui';
import { useState } from 'react';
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
import { ParentRow, parentOf } from '~/components/ParentRow.tsx';
import { RecordForm } from '~/components/RecordForm.tsx';
import { useAccess } from '~/lib/access.tsx';
import { textOf } from '~/lib/format.ts';
import { FILE_FOLDER_TYPE } from '~/lib/records.ts';
import type { Outputs } from '~/lib/types.ts';
import { savingOf, useCrud, useRemoveOptions } from '~/lib/useCrud.ts';
import { websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { useFolders } from './files.ts';

type Folder = Outputs['fileFolders']['get'];

/** The folder the panel shows; its slots share this one query. */
const useFolder = (id: string) => useQuery(orpc.fileFolders.get.queryOptions({ input: { id } }));

/** A new folder (`folder` undefined), in `parentId` to begin with, or changes to one. */
const FolderForm = ({
  websiteId,
  folder,
  parentId = null,
  onSaved,
  onCancel,
}: {
  websiteId: string;
  folder?: Folder;
  parentId?: string | null;
  onSaved?: (id: string) => void;
  onCancel: () => void;
}) => {
  const { can } = useAccess();
  const folders = useFolders(websiteId);
  const [shared, setShared] = useState(folder?.shared ?? false);
  const done = useCrud(orpc.fileFolders.key()).saveOptions(onSaved);
  const create = useMutation(orpc.fileFolders.create.mutationOptions(done));
  const update = useMutation(orpc.fileFolders.update.mutationOptions(done));

  const save = (form: FormData) => {
    const fields = { name: textOf(form.get('name')), parentId: parentOf(form), shared };

    if (folder) update.mutate({ id: folder.id, ...fields });
    else create.mutate({ websiteId, ...fields });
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
      <ParentRow
        items={folders}
        selfId={folder?.id}
        initial={folder ? folder.parentId : parentId}
      />
      <FormRow
        id="folder-shared"
        label="Shared"
        icon={IconUsersGroup}
        hint="Everyone sees the files here and in the folders in it, also members who see only their own."
      >
        <Switch
          id="folder-shared"
          className="justify-self-start"
          checked={shared}
          onCheckedChange={setShared}
        />
      </FormRow>
    </RecordForm>
  );
};

export const FolderNew = (props: TRecordDraftProps) => {
  const websiteId = draftWebsiteId(props);

  const { parentId } = props.defaults;

  if (!websiteId) return <NoWebsite />;

  return (
    <FolderForm
      websiteId={websiteId}
      parentId={typeof parentId === 'string' ? parentId : null}
      onSaved={props.onCreated}
      onCancel={props.onCancel}
    />
  );
};

export const FolderTitle = ({ contentId }: TRecordSlotProps) => (
  <PanelTitle query={useFolder(contentId)} title={(folder) => folder.name} />
);

/** Delete, after asking: where the folder was shows next, with what it held. */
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
                .confirmDelete(
                  folder.name,
                  'The files and folders in it move up to where it is now.',
                )
                .then(() =>
                  remove.mutate(
                    { id: folder.id },
                    {
                      onSuccess: () =>
                        void navigate(
                          websitePath(
                            folder.websiteId,
                            ['media', folder.parentId ?? ''].filter(Boolean).join('/'),
                          ),
                        ),
                    },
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
