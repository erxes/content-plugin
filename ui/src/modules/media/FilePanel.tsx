import {
  IconAlignLeft,
  IconCalendar,
  IconCamera,
  IconDownload,
  IconFolder,
  IconLetterCase,
  IconRulerMeasure,
  IconTrash,
  IconUser,
  IconTextCaption,
} from '@tabler/icons-react';
import { memberQueries } from '@erxes/core-contract/client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Input,
  MemberInline,
  readImage,
  Textarea,
  type TRecordSlotProps,
  useFormat,
} from 'erxes-ui';
import { useState } from 'react';
import { ChoiceSelect } from '~/components/ChoiceSelect.tsx';
import { FormRow } from '~/components/FormRow.tsx';
import { MoreMenu } from '~/components/list/RowMenu.tsx';
import { Field, Loaded, PanelTitle, Section, useResetKey } from '~/components/Panel.tsx';
import { RecordForm } from '~/components/RecordForm.tsx';
import { fileSize } from '~/lib/files.ts';
import { textOf } from '~/lib/format.ts';
import type { LibraryFile } from '~/lib/types.ts';
import { useCrud } from '~/lib/useCrud.ts';
import { orpc } from '~/orpc.ts';
import { FileThumb } from './FileGrid.tsx';
import { useCanChange, useFolders } from './files.ts';
import { UsedIn } from './UsedIn.tsx';
import { useFileActions } from './useFileActions.ts';

/** The file the panel shows; its slots share this one query. */
const useFile = (id: string) => useQuery(orpc.files.get.queryOptions({ input: { id } }));

export const FileTitle = ({ contentId }: TRecordSlotProps) => (
  <PanelTitle query={useFile(contentId)} title={(file) => file.name} />
);

export const FileActions = ({ contentId }: TRecordSlotProps) => {
  const file = useFile(contentId).data;
  const canChange = useCanChange();
  const { remove } = useFileActions();

  if (!file) return null;

  return (
    <MoreMenu
      ghost
      actions={[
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
      ]}
    />
  );
};

/** "No folder" in a select, which can't hold an empty value. */
const NONE = 'none';

/** What members write about the file; a field that takes it from the library starts with it. */
const FileForm = ({ file, onReset }: { file: LibraryFile; onReset: () => void }) => {
  const queryClient = useQueryClient();
  const folders = useFolders(file.websiteId);
  const [folderId, setFolderId] = useState(file.folderId ?? NONE);
  const canChange = useCanChange();
  const crud = useCrud(orpc.files.key());

  const update = useMutation(
    orpc.files.update.mutationOptions(
      crud.saveOptions(
        () => void queryClient.invalidateQueries({ queryKey: orpc.fileFolders.key() }),
      ),
    ),
  );

  const save = (form: FormData) =>
    update.mutate({
      id: file.id,
      name: textOf(form.get('name')),
      alt: textOf(form.get('alt')),
      caption: textOf(form.get('caption')),
      credit: textOf(form.get('credit')),
      folderId: folderId === NONE ? null : folderId,
    });

  return (
    <RecordForm
      busy={update.isPending}
      readOnly={!canChange(file)}
      onSubmit={save}
      onCancel={onReset}
    >
      <FormRow id="file-name" label="Name" icon={IconLetterCase} required>
        <Input id="file-name" name="name" required maxLength={500} defaultValue={file.name} />
      </FormRow>
      {file.kind === 'image' && (
        <FormRow
          id="file-alt"
          label="Alt text"
          icon={IconAlignLeft}
          hint="What it shows, for readers who can't see it. It fills in by itself wherever the picture is used next."
        >
          <Textarea id="file-alt" name="alt" rows={2} maxLength={500} defaultValue={file.alt} />
        </FormRow>
      )}
      <FormRow id="file-caption" label="Caption" icon={IconTextCaption}>
        <Textarea
          id="file-caption"
          name="caption"
          rows={2}
          maxLength={1000}
          defaultValue={file.caption}
        />
      </FormRow>
      <FormRow id="file-credit" label="Credit" icon={IconCamera} hint="Who made it.">
        <Input id="file-credit" name="credit" maxLength={300} defaultValue={file.credit} />
      </FormRow>
      <FormRow label="Folder" icon={IconFolder}>
        <ChoiceSelect
          label="Folder"
          value={folderId}
          choices={[
            { value: NONE, label: 'No folder' },
            ...folders.map((folder) => ({ value: folder.id, label: folder.name })),
          ]}
          onChange={setFolderId}
        />
      </FormRow>
    </RecordForm>
  );
};

const FileFields = ({ file }: { file: LibraryFile }) => {
  const format = useFormat();
  const reset = useResetKey(file.updatedAt);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <a href={readImage(file.url)} target="_blank" rel="noreferrer" className="m-3 mb-0 block">
        <FileThumb file={file} width={800} className="h-56 w-full" />
        <span className="sr-only">{file.name}</span>
      </a>
      <Section title="Used in">
        <UsedIn fileId={file.id} websiteId={file.websiteId} />
      </Section>
      <Section title="File">
        <Field label="Size" icon={IconRulerMeasure}>
          <span className="truncate">{`${fileSize(file.size)} · ${file.contentType}`}</span>
        </Field>
        <Field label="Uploaded" icon={IconCalendar}>
          {format.dateTime(file.createdAt)}
        </Field>
        {file.uploadedBy && (
          <Field label="Uploaded by" icon={IconUser}>
            <MemberInline memberId={file.uploadedBy} members={memberQueries} />
          </Field>
        )}
      </Section>
      <FileForm key={reset.key} file={file} onReset={reset.reset} />
    </div>
  );
};

/** The Detail tab: the file, what uses it, and what members wrote about it. */
export const FileDetail = ({ contentId }: TRecordSlotProps) => (
  <Loaded query={useFile(contentId)}>{(file) => <FileFields file={file} />}</Loaded>
);
