import {
  IconCheck,
  IconFile,
  IconFileText,
  IconMovie,
  IconMusic,
  IconPhoto,
  type Icon,
} from '@tabler/icons-react';
import { Checkbox, cn, type NextPage, Skeleton, useLoadOnScroll } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';
import { fileSize } from '~/lib/files.ts';
import type { LibraryFile } from '~/lib/types.ts';
import { type FileKind, imageAt } from './files.ts';

const KIND_ICONS: Record<FileKind, Icon> = {
  image: IconPhoto,
  video: IconMovie,
  audio: IconMusic,
  document: IconFileText,
  other: IconFile,
};

/** English source text of each kind. */
export const KIND_LABELS: Record<FileKind, string> = {
  image: 'Images',
  video: 'Videos',
  audio: 'Audio',
  document: 'Documents',
  other: 'Other files',
};

/** The picture itself, small, or its kind's icon for a file that isn't one. */
export const FileThumb = ({
  file,
  width = 320,
  icon = 'size-10',
  className,
}: {
  file: LibraryFile;
  width?: number;
  /** The icon's size, for a file that isn't a picture. */
  icon?: string;
  className?: string;
}) => {
  const KindIcon = KIND_ICONS[file.kind];

  return (
    <span
      className={cn(
        'flex items-center justify-center overflow-hidden rounded-md border bg-muted text-muted-foreground',
        className,
      )}
    >
      {file.kind === 'image' ? (
        <img
          src={imageAt(file, width)}
          alt=""
          loading="lazy"
          decoding="async"
          className="size-full object-contain"
        />
      ) : (
        <KindIcon className={icon} stroke={1.25} aria-hidden="true" />
      )}
    </span>
  );
};

const GRID = 'grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6 2xl:grid-cols-8';

const Loading = () => (
  <div className={GRID} aria-hidden="true">
    {Array.from({ length: 12 }, (_, index) => (
      <Skeleton key={index} className="aspect-square w-full" />
    ))}
  </div>
);

interface TileProps {
  file: LibraryFile;
  selected: boolean;
  /** Undefined: the member can't select it. */
  onToggle?: () => void;
  /** Opens the file, and a box selects it; without it, a click selects. */
  onOpen?: () => void;
}

const Tile = ({ file, selected, onToggle, onOpen }: TileProps) => {
  const t = useT();

  return (
    <li className="group relative">
      <button
        type="button"
        aria-pressed={onOpen ? undefined : selected}
        onClick={onOpen ?? onToggle}
        className="flex w-full cursor-pointer flex-col gap-1 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <FileThumb
          file={file}
          className={cn('aspect-square w-full', selected && 'ring-2 ring-primary')}
        />
        <span className="truncate text-xs font-medium">{file.name}</span>
        <span className="text-xs text-muted-foreground">{fileSize(file.size)}</span>
      </button>
      {onOpen && onToggle && (
        <span
          className={cn(
            'absolute top-2 left-2 flex rounded-sm bg-background',
            !selected && 'group-hover:opacity-100 focus-within:opacity-100 pointer-fine:opacity-0',
          )}
        >
          <Checkbox
            aria-label={t('Select {{name}}', { name: file.name })}
            checked={selected}
            onCheckedChange={onToggle}
          />
        </span>
      )}
      {!onOpen && selected && (
        <span className="absolute top-2 left-2 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <IconCheck className="size-3.5" aria-hidden="true" />
        </span>
      )}
    </li>
  );
};

/** Library files as small pictures; more load as the grid scrolls. */
export const FileGrid = ({
  files,
  loading,
  pages,
  selected,
  canSelect = () => true,
  onToggle,
  onOpen,
}: {
  files: LibraryFile[];
  loading: boolean;
  pages: NextPage;
  /** The ids selected. */
  selected: ReadonlySet<string>;
  canSelect?: (file: LibraryFile) => boolean;
  onToggle: (file: LibraryFile) => void;
  onOpen?: (file: LibraryFile) => void;
}) => {
  const end = useLoadOnScroll(pages);

  if (loading) return <Loading />;

  return (
    <>
      <ul className={GRID}>
        {files.map((file) => (
          <Tile
            key={file.id}
            file={file}
            selected={selected.has(file.id)}
            onToggle={canSelect(file) ? () => onToggle(file) : undefined}
            onOpen={onOpen && (() => onOpen(file))}
          />
        ))}
      </ul>
      <div ref={end} />
    </>
  );
};
