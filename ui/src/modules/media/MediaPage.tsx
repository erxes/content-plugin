import {
  IconAlignLeft,
  IconCalendar,
  IconCamera,
  IconCategory,
  IconFolderSymlink,
  IconLetterCase,
  IconLink,
  IconPhoto,
  IconRulerMeasure,
  IconTrash,
  IconUpload,
  IconUser,
} from '@tabler/icons-react';
import {
  Button,
  DropdownMenu,
  Empty,
  ListFilterEmpty,
  Separator,
  Spinner,
  useListFilterParams,
  useOpenRecord,
} from 'erxes-ui';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { ContentPage } from '~/components/ContentPage.tsx';
import { ListBar, type ListField } from '~/components/list/ListBar.tsx';
import { MoreMenu } from '~/components/list/RowMenu.tsx';
import { ActionBar } from '~/components/list/SelectionBar.tsx';
import { DropZone } from '~/components/media/DropZone.tsx';
import { useT } from '~/i18n/i18n.ts';
import { FILE_FOLDER_TYPE, FILE_TYPE } from '~/lib/records.ts';
import type { LibraryFile } from '~/lib/types.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { FileGrid, KIND_LABELS } from './FileGrid.tsx';
import { useCanChange, useCanUpload, useFolders, useLibrary } from './files.ts';
import { useFileActions } from './useFileActions.ts';
import { useLibraryUpload } from './useLibraryUpload.tsx';

/** What the bar narrows files by; the API applies each (`files.list`). */
const FIELDS: ListField[] = [
  {
    path: 'subject.kind',
    label: 'Type',
    type: 'select',
    icon: IconCategory,
    options: Object.entries(KIND_LABELS).map(([value, label]) => ({ value, label })),
  },
  { path: 'subject.name', label: 'Name', type: 'text', icon: IconLetterCase },
  { path: 'subject.alt', label: 'Alt text', type: 'text', icon: IconAlignLeft },
  { path: 'subject.credit', label: 'Credit', type: 'text', icon: IconCamera },
  { path: 'subject.uploadedBy', label: 'Uploaded by', type: 'member', icon: IconUser },
  { path: 'subject.used', label: 'In use', type: 'boolean', icon: IconLink },
  { path: 'subject.size', label: 'Size (MB)', type: 'number', icon: IconRulerMeasure },
  { path: 'subject.createdAt', label: 'Uploaded', type: 'date', icon: IconCalendar },
];

/** The header's Upload button: how far it is while files go up. */
const UploadButton = ({ upload }: { upload: ReturnType<typeof useLibraryUpload> }) => {
  const t = useT();
  const { progress } = upload;

  return (
    <Button disabled={upload.uploading} onClick={upload.choose}>
      {progress ? <Spinner size="sm" /> : <IconUpload />}
      {progress
        ? t('Uploading {{done}} of {{total}}…', { done: progress.done, total: progress.total })
        : t('Upload files')}
    </Button>
  );
};

/** What can be done with the selected files: move them to a folder, or delete them. */
const MediaActions = ({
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
              {folders.map((folder) => (
                <DropdownMenu.Item key={folder.id} onClick={() => moveTo(folder.id)}>
                  {folder.name}
                </DropdownMenu.Item>
              ))}
            </DropdownMenu.Content>
          </DropdownMenu>
        </>
      )}
    </ActionBar>
  );
};

const NoFiles = ({ inFolder }: { inFolder: boolean }) => {
  const t = useT();

  return (
    <ListFilterEmpty
      fallback={
        <Empty className="my-12">
          <Empty.Header>
            <Empty.Media variant="icon">
              <IconPhoto />
            </Empty.Media>
            <Empty.Title>{t(inFolder ? 'No files here yet' : 'No files yet')}</Empty.Title>
            <Empty.Description>
              {t(
                inFolder
                  ? 'Upload files here, or select some in the library and move them.'
                  : 'Drop pictures, videos and documents here. Files your posts and pages use show up by themselves.',
              )}
            </Empty.Description>
          </Empty.Header>
        </Empty>
      }
    />
  );
};

/** A folder's files selected for a change. A member selects only the ones they may change. */
const useSelection = (files: LibraryFile[]) => {
  const canChange = useCanChange();
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  const chosen = files.filter((file) => ids.has(file.id) && canChange(file));

  return {
    chosen,
    toggle: (file: LibraryFile) =>
      setIds((now) => {
        const next = new Set(now);

        if (!next.delete(file.id)) next.add(file.id);

        return next;
      }),
    clear: () => setIds(new Set()),
    canChange,
  };
};

const Library = ({ folderId }: { folderId?: string }) => {
  const { open } = useOpenRecord();
  const { websiteId, website } = useWebsite();
  const { filter, search } = useListFilterParams();
  const { query, files } = useLibrary({ websiteId, folderId, search, filter });
  const folder = useFolders(websiteId).find((each) => each.id === folderId);
  const selection = useSelection(files);
  const upload = useLibraryUpload(websiteId, folderId);
  const canUpload = useCanUpload();

  return (
    <ContentPage
      icon={IconPhoto}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Media', ...(folderId && { to: websitePath(websiteId, 'media') }) },
        ...(folder ? [{ label: folder.name }] : []),
      ]}
      filters={
        <ListBar
          id="media"
          allLabel="All files"
          fields={FIELDS}
          total={query.data?.pages[0]?.totalCount}
        />
      }
      actions={
        <>
          {folder && (
            <MoreMenu
              actions={[
                {
                  label: 'Folder settings',
                  icon: IconLetterCase,
                  onClick: () => open({ contentType: FILE_FOLDER_TYPE, contentId: folder.id }),
                },
              ]}
            />
          )}
          {canUpload && <UploadButton upload={upload} />}
        </>
      }
    >
      <div className="flex flex-col gap-3 p-3 pb-24">
        {canUpload && (
          <>
            {upload.input}
            <DropZone
              attacher={upload}
              icon={IconUpload}
              label="Upload files"
              multiple
              className="h-20 w-full flex-col"
            />
          </>
        )}
        {query.error && <p className="text-sm text-destructive">{query.error.message}</p>}
        {!query.isPending && !query.error && !files.length ? (
          <NoFiles inFolder={Boolean(folderId)} />
        ) : (
          <FileGrid
            files={files}
            loading={query.isPending}
            pages={query}
            selected={new Set(selection.chosen.map((file) => file.id))}
            canSelect={selection.canChange}
            onToggle={selection.toggle}
            onOpen={(file) => open({ contentType: FILE_TYPE, contentId: file.id })}
          />
        )}
      </div>
      <MediaActions websiteId={websiteId} files={selection.chosen} onClear={selection.clear} />
    </ContentPage>
  );
};

/** `cms/:websiteId/media` and `media/:folderId`: the website's files, to find, describe and reuse. */
export const MediaPage = () => {
  const { folderId } = useParams<{ folderId: string }>();

  // A selection belongs to the folder it was made in.
  return <Library key={folderId ?? ''} folderId={folderId} />;
};
