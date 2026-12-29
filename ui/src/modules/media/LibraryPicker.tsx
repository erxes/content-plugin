import { IconPhoto, IconSearch } from '@tabler/icons-react';
import { Button, Dialog, InputGroup } from 'erxes-ui';
import { useDeferredValue, useState } from 'react';
import { ChoiceSelect } from '~/components/ChoiceSelect.tsx';
import { EmptyState } from '~/components/States.tsx';
import { useT } from '~/i18n/i18n.ts';
import type { LibraryFile } from '~/lib/types.ts';
import { FileGrid, KIND_LABELS } from './FileGrid.tsx';
import { type FileKind, useFolders, useLibrary } from './files.ts';

/** "Any" in a select, which can't hold an empty value. */
const ANY = 'any';

type Kinds = FileKind | typeof ANY;

const KIND_CHOICES: { value: Kinds; label: string }[] = [
  { value: ANY, label: 'All files' },
  { value: 'image', label: KIND_LABELS.image },
  { value: 'video', label: KIND_LABELS.video },
  { value: 'audio', label: KIND_LABELS.audio },
  { value: 'document', label: KIND_LABELS.document },
  { value: 'other', label: KIND_LABELS.other },
];

/** What the picker shows: words, a folder, and a kind where the field takes any. */
interface Narrow {
  search: string;
  folderId: string;
  kind: Kinds;
}

/** The picker's search box, and its kind and folder. */
const PickerBar = ({
  websiteId,
  anyKind,
  narrow,
  onChange,
}: {
  websiteId: string;
  anyKind: boolean;
  narrow: Narrow;
  onChange: (narrow: Narrow) => void;
}) => {
  const t = useT();
  const folders = useFolders(websiteId);

  return (
    <div className="flex flex-wrap gap-2">
      <InputGroup className="min-w-48 flex-1">
        <InputGroup.Addon>
          <IconSearch />
        </InputGroup.Addon>
        <InputGroup.Input
          type="search"
          aria-label={t('Search files')}
          placeholder={t('Search by name, alt text, caption or credit')}
          value={narrow.search}
          onChange={(event) => onChange({ ...narrow, search: event.target.value })}
        />
      </InputGroup>
      {anyKind && (
        <div className="w-44">
          <ChoiceSelect
            label="Type"
            value={narrow.kind}
            choices={KIND_CHOICES}
            onChange={(kind) => onChange({ ...narrow, kind })}
          />
        </div>
      )}
      {folders.length > 0 && (
        <div className="w-44">
          <ChoiceSelect
            label="Folder"
            value={narrow.folderId}
            choices={[
              { value: ANY, label: 'All folders' },
              ...folders.map((folder) => ({ value: folder.id, label: folder.name })),
            ]}
            onChange={(folderId) => onChange({ ...narrow, folderId })}
          />
        </div>
      )}
    </div>
  );
};

/** The library's files that match, or that there are none. */
const PickerFiles = ({
  websiteId,
  kinds,
  narrow,
  picked,
  onToggle,
}: {
  websiteId: string;
  kinds?: FileKind[];
  narrow: Narrow;
  picked: LibraryFile[];
  onToggle: (file: LibraryFile) => void;
}) => {
  const t = useT();
  const words = useDeferredValue(narrow.search.trim());

  const { query, files } = useLibrary({
    websiteId,
    search: words || undefined,
    folderId: narrow.folderId === ANY ? undefined : narrow.folderId,
    kinds: kinds ?? (narrow.kind === ANY ? undefined : [narrow.kind]),
  });

  if (query.error) return <p className="text-sm text-destructive">{query.error.message}</p>;

  if (!query.isPending && !files.length) {
    return (
      <EmptyState
        icon={words ? IconSearch : IconPhoto}
        title={t(words ? 'No matches' : 'No files here yet')}
        description={t('Files uploaded for the website or used on it show here.')}
      />
    );
  }

  return (
    <FileGrid
      files={files}
      loading={query.isPending}
      pages={query}
      selected={new Set(picked.map((file) => file.id))}
      onToggle={onToggle}
    />
  );
};

/**
 * Picks files the website already has, instead of uploading them again: one, or with `multiple`
 * several in the order clicked. `kinds` keeps to what the field takes; without it the member may
 * narrow them.
 */
export const LibraryPicker = ({
  websiteId,
  kinds,
  multiple = false,
  onPick,
  onClose,
}: {
  websiteId: string;
  kinds?: FileKind[];
  multiple?: boolean;
  onPick: (files: LibraryFile[]) => void;
  onClose: () => void;
}) => {
  const t = useT();
  const [narrow, setNarrow] = useState<Narrow>({ search: '', folderId: ANY, kind: ANY });
  const [picked, setPicked] = useState<LibraryFile[]>([]);

  const toggle = (file: LibraryFile) =>
    setPicked((now) => {
      if (now.some((each) => each.id === file.id)) return now.filter((each) => each.id !== file.id);

      return multiple ? [...now, file] : [file];
    });

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <Dialog.Content className="flex h-160 max-h-dvh max-w-4xl flex-col">
        <Dialog.Header>
          <Dialog.Title>{t('Media library')}</Dialog.Title>
          <Dialog.Description>
            {t(multiple ? 'Pick files in the order they should show.' : 'Pick one file.')}
          </Dialog.Description>
        </Dialog.Header>
        <PickerBar websiteId={websiteId} anyKind={!kinds} narrow={narrow} onChange={setNarrow} />
        <div className="-mx-1 min-h-0 flex-1 overflow-y-auto p-1">
          <PickerFiles
            websiteId={websiteId}
            kinds={kinds}
            narrow={narrow}
            picked={picked}
            onToggle={toggle}
          />
        </div>
        <Dialog.Footer>
          <Button type="button" variant="ghost" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button type="button" disabled={!picked.length} onClick={() => onPick(picked)}>
            {picked.length > 1 ? t('Add {{total}} files', { total: picked.length }) : t('Add')}
          </Button>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog>
  );
};
