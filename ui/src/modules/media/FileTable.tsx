import { memberQueries } from '@erxes/core-contract/client';
import {
  IconAlignLeft,
  IconCalendar,
  IconCategory,
  IconFolder,
  IconLetterCase,
  IconPencil,
  IconPhoto,
  IconRulerMeasure,
  IconUser,
} from '@tabler/icons-react';
import { MemberInline, RecordTable, type RecordTableColumnDef, useOpenRecord } from 'erxes-ui';
import { DateCell, FigureCell, head, NameCell, TextCell } from '~/components/list/cells.tsx';
import { ListTable, useSelectedRows } from '~/components/list/ListTable.tsx';
import { MORE_COLUMN } from '~/components/list/RowMenu.tsx';
import { useT } from '~/i18n/i18n.ts';
import { fileSize } from '~/lib/files.ts';
import { FILE_TYPE } from '~/lib/records.ts';
import type { LibraryFile } from '~/lib/types.ts';
import { FileThumb, KIND_LABELS } from './FileGrid.tsx';
import { folderPath, useCanSelect, useFolders, type useLibrary } from './files.ts';
import { MediaActions } from './MediaActions.tsx';
import { useFileMenu } from './useFileMenu.ts';

const useOpenFile = () => {
  const { open } = useOpenRecord();

  return (file: LibraryFile) => open({ contentType: FILE_TYPE, contentId: file.id });
};

const FileName = ({ file }: { file: LibraryFile }) => {
  const open = useOpenFile();

  return (
    <NameCell onClick={() => open(file)}>
      <FileThumb file={file} width={80} icon="size-4" className="size-6 shrink-0" />
      <span className="truncate">{file.name}</span>
    </NameCell>
  );
};

const KindCell = ({ file }: { file: LibraryFile }) => {
  const t = useT();

  return <TextCell>{t(KIND_LABELS[file.kind])}</TextCell>;
};

/** The file's folder, after the ones it is in. */
const FolderCell = ({ file }: { file: LibraryFile }) => {
  const path = folderPath(useFolders(file.websiteId), file.folderId);

  return <TextCell>{path.map((folder) => folder.name).join(' › ')}</TextCell>;
};

const COLUMNS: RecordTableColumnDef<LibraryFile>[] = [
  RecordTable.checkboxColumnOf<LibraryFile>(),
  MORE_COLUMN,
  {
    id: 'name',
    header: head(IconLetterCase, 'Name'),
    size: 320,
    cell: ({ row }) => <FileName file={row.original} />,
  },
  {
    id: 'kind',
    header: head(IconCategory, 'Type'),
    size: 120,
    cell: ({ row }) => <KindCell file={row.original} />,
  },
  {
    id: 'size',
    header: head(IconRulerMeasure, 'Size'),
    size: 100,
    cell: ({ row }) => <FigureCell value={fileSize(row.original.size)} />,
  },
  {
    id: 'folder',
    header: head(IconFolder, 'Folder'),
    size: 200,
    cell: ({ row }) => <FolderCell file={row.original} />,
  },
  {
    id: 'alt',
    header: head(IconAlignLeft, 'Alt text'),
    size: 220,
    cell: ({ row }) => <TextCell>{row.original.alt}</TextCell>,
  },
  {
    id: 'uploadedBy',
    header: head(IconUser, 'Uploaded by'),
    size: 180,
    cell: ({ row: { original } }) =>
      original.uploadedBy && (
        <span className="flex min-w-0 items-center gap-2 truncate px-2 leading-normal">
          <MemberInline memberId={original.uploadedBy} members={memberQueries} />
        </span>
      ),
  },
  {
    id: 'createdAt',
    header: head(IconCalendar, 'Uploaded'),
    size: 180,
    cell: ({ row }) => <DateCell value={row.original.createdAt} />,
  },
];

/** The bar for the selected rows: it acts on the ones the member may select. */
const TableActions = ({ websiteId, files }: { websiteId: string; files: LibraryFile[] }) => {
  const { table } = RecordTable.useRecordTable();
  const canSelect = useCanSelect();

  return (
    <MediaActions
      websiteId={websiteId}
      files={useSelectedRows(files).filter(canSelect)}
      onClear={() => table.resetRowSelection(true)}
    />
  );
};

/** Library files as a table, for reading their details side by side. */
export const FileTable = ({
  websiteId,
  files,
  query,
}: {
  websiteId: string;
  files: LibraryFile[];
  query: ReturnType<typeof useLibrary>['query'];
}) => {
  const open = useOpenFile();
  const menu = useFileMenu();

  return (
    <ListTable
      tableId="media"
      columns={COLUMNS}
      stickyColumns={['checkbox', 'more', 'name']}
      rows={files}
      loading={query.isPending}
      hasNextPage={query.hasNextPage}
      onFetchMore={() => void query.fetchNextPage()}
      rowMenu={(file) => ({
        name: file.name,
        actions: [{ label: 'Open', icon: IconPencil, onClick: () => open(file) }, ...menu(file)],
      })}
      empty={{ icon: IconPhoto, title: 'No files yet' }}
    >
      <TableActions websiteId={websiteId} files={files} />
    </ListTable>
  );
};
