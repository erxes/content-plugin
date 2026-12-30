import {
  IconAlignLeft,
  IconCalendar,
  IconCamera,
  IconCategory,
  IconDownload,
  IconFolderCog,
  IconFolderPlus,
  IconLayoutGrid,
  IconLetterCase,
  IconLink,
  IconPhoto,
  IconRulerMeasure,
  IconUpload,
  IconUser,
} from '@tabler/icons-react';
import {
  Button,
  cn,
  DisplayMenu,
  Empty,
  ListFilterEmpty,
  Spinner,
  useListDisplay,
  useListFilterParams,
  useOpenRecord,
} from 'erxes-ui';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { FeatureOff } from '~/components/FeatureOff.tsx';
import { ContentPage } from '~/components/ContentPage.tsx';
import { ListBar, type ListField } from '~/components/list/ListBar.tsx';
import { MoreMenu } from '~/components/list/RowMenu.tsx';
import { DropZone } from '~/components/media/DropZone.tsx';
import { useT } from '~/i18n/i18n.ts';
import { FILE_FOLDER_TYPE, FILE_TYPE } from '~/lib/records.ts';
import { useAccess } from '~/lib/access.tsx';
import type { LibraryFile } from '~/lib/types.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { FileGrid, KIND_LABELS } from './FileGrid.tsx';
import {
  type Folder,
  folderPath,
  useCanSelect,
  useCanUpload,
  useFolders,
  useLibrary,
} from './files.ts';
import { FileTable } from './FileTable.tsx';
import { FolderLinks } from './FolderLinks.tsx';
import { MediaActions } from './MediaActions.tsx';
import { useDownload } from './useDownload.ts';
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

/** Files as small pictures, with the bar for the selected ones. */
const FilePictures = ({
  websiteId,
  files,
  query,
}: {
  websiteId: string;
  files: LibraryFile[];
  query: ReturnType<typeof useLibrary>['query'];
}) => {
  const { open } = useOpenRecord();
  const selection = useSelection(files);

  return (
    <>
      <FileGrid
        files={files}
        loading={query.isPending}
        pages={query}
        selected={new Set(selection.chosen.map((file) => file.id))}
        canSelect={selection.canSelect}
        onToggle={selection.toggle}
        onOpen={(file) => open({ contentType: FILE_TYPE, contentId: file.id })}
      />
      <MediaActions websiteId={websiteId} files={selection.chosen} onClear={selection.clear} />
    </>
  );
};

/** A folder's files selected to change or download, of those the member may select. */
const useSelection = (files: LibraryFile[]) => {
  const canSelect = useCanSelect();
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  const chosen = files.filter((file) => ids.has(file.id) && canSelect(file));

  return {
    chosen,
    toggle: (file: LibraryFile) =>
      setIds((now) => {
        const next = new Set(now);

        if (!next.delete(file.id)) next.add(file.id);

        return next;
      }),
    clear: () => setIds(new Set()),
    canSelect,
  };
};

/** Where the member's choice between pictures and a table is kept. */
const DISPLAY = 'content-media';

/** The library's displays: small pictures, or a table. */
const useDisplays = () => {
  const t = useT();

  return [{ key: 'grid', label: t('Grid'), icon: IconLayoutGrid }, 'table'] as const;
};

/** What Download all gives, in words: the open folder's files or every one, or those found. */
const downloadLabel = (inFolder: boolean, narrowed: boolean) => {
  if (inFolder) {
    return narrowed
      ? 'Download files found here and in folders inside'
      : 'Download this folder and folders inside';
  }

  return narrowed ? 'Download all files found' : 'Download all files';
};

/** What can be done with the library, or with the folder that is open. */
const LibraryMenu = ({ websiteId, folder }: { websiteId: string; folder?: Folder }) => {
  const { can } = useAccess();
  const { open, openNew } = useOpenRecord();
  const { filter, search } = useListFilterParams();
  const { all } = useDownload();

  return (
    <MoreMenu
      actions={[
        ...(can('file.download')
          ? [
              {
                label: downloadLabel(Boolean(folder), Boolean(search || filter)),
                icon: IconDownload,
                onClick: () => all.mutate({ websiteId, folderId: folder?.id, search, filter }),
              },
            ]
          : []),
        ...(folder
          ? [
              {
                label: 'Folder settings',
                icon: IconFolderCog,
                onClick: () => open({ contentType: FILE_FOLDER_TYPE, contentId: folder.id }),
              },
            ]
          : []),
        ...(folder && can('file.manage')
          ? [
              {
                label: 'New folder in this one',
                icon: IconFolderPlus,
                onClick: () =>
                  openNew(FILE_FOLDER_TYPE, { websiteId: folder.websiteId, parentId: folder.id }),
              },
            ]
          : []),
      ]}
    />
  );
};

const Library = ({ folderId }: { folderId?: string }) => {
  const { websiteId, website } = useWebsite();
  const { filter, search } = useListFilterParams();
  const { query, files } = useLibrary({ websiteId, folderId, search, filter });
  const folders = useFolders(websiteId);
  const path = folderPath(folders, folderId);
  const folder = path.at(-1);
  const narrowed = Boolean(search || filter);
  const displays = useDisplays();
  const [display] = useListDisplay(DISPLAY, displays);
  const upload = useLibraryUpload(websiteId, folderId);
  const canUpload = useCanUpload();

  return (
    <ContentPage
      icon={IconPhoto}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Media', ...(folderId && { to: websitePath(websiteId, 'media') }) },
        ...path.map((each) => ({
          label: each.name,
          ...(each !== folder && { to: websitePath(websiteId, `media/${each.id}`) }),
        })),
      ]}
      filters={
        <ListBar
          id="media"
          allLabel="All files"
          fields={FIELDS}
          total={query.data?.pages[0]?.totalCount}
          display={<DisplayMenu list={DISPLAY} displays={displays} />}
        />
      }
      actions={
        <>
          <LibraryMenu websiteId={websiteId} folder={folder} />
          {canUpload && <UploadButton upload={upload} />}
        </>
      }
    >
      <div className={cn('flex flex-col gap-3 p-3', display === 'grid' ? 'pb-24' : 'pb-0')}>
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
        {!narrowed && (
          <FolderLinks
            websiteId={websiteId}
            folders={folders.filter((each) => each.parentId === (folderId ?? null))}
          />
        )}
        {query.error && <p className="text-sm text-destructive">{query.error.message}</p>}
        {!query.isPending && !query.error && !files.length ? (
          <NoFiles inFolder={Boolean(folderId)} />
        ) : (
          display === 'grid' && <FilePictures websiteId={websiteId} files={files} query={query} />
        )}
      </div>
      {display === 'table' && (query.isPending || files.length > 0) && (
        <FileTable websiteId={websiteId} files={files} query={query} />
      )}
    </ContentPage>
  );
};

/** An old link's page while the website has its library off. */
const LibraryOff = () => {
  const { websiteId, website } = useWebsite();

  return (
    <ContentPage
      icon={IconPhoto}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Media' },
      ]}
    >
      <FeatureOff
        websiteId={websiteId}
        section="media"
        icon={IconPhoto}
        title="Media is off for this website"
        link="Turn it on in the website settings"
      />
    </ContentPage>
  );
};

/** `cms/:websiteId/media` and `media/:folderId`: the website's files, to find, describe and reuse. */
export const MediaPage = () => {
  const { folderId } = useParams<{ folderId: string }>();

  const { website, loading } = useWebsite();

  // No file is asked for until the website says its library is on.
  if (loading) return <Spinner className="m-6" />;

  if (website?.mediaEnabled === false) return <LibraryOff />;

  // A selection belongs to the folder it was made in.
  return <Library key={folderId ?? ''} folderId={folderId} />;
};
