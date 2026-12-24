import { IconCornerDownRight } from '@tabler/icons-react';
import { Combobox, EntityPicker, Popover } from 'erxes-ui';
import { useState } from 'react';
import { useT } from '~/i18n/i18n.ts';
import { type TreeCategory, type TreeRow, treeRows } from '~/lib/categoryTree.ts';
import { descendantsOf } from '~/lib/tree.ts';
import { useOwnName } from './ChoiceSelect.tsx';

/** A row's name, indented a step per level, with a turn mark under its parent. */
const TreeName = ({ row }: { row: TreeRow }) => (
  <span className="flex min-w-0 items-center gap-1">
    {Array.from({ length: Math.max(row.depth - 1, 0) }, (_, step) => (
      <span key={step} className="w-4 shrink-0" />
    ))}
    {row.depth > 0 && (
      <IconCornerDownRight aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
    )}
    <span className="truncate" title={row.name}>
      {row.name}
    </span>
  </span>
);

/**
 * The searchable list of a picker for categories, or for any records that nest the same way:
 * each under its parent, and a search keeps the matches with the parents that lead to them.
 * `exclude` hides ids and the ones under them, as a record can't sit under itself.
 */
export const TreeList = ({
  items,
  value,
  onValueChange,
  multiple,
  noneLabel,
  exclude = [],
  loading,
  error,
}: {
  items: TreeCategory[];
  value: string[];
  onValueChange: (ids: string[]) => void;
  multiple?: boolean;
  /** English source text: a first row that picks none. */
  noneLabel?: string;
  exclude?: string[];
  loading?: boolean;
  error?: Error | null;
}) => {
  const t = useT();
  const [search, setSearch] = useState('');
  const hidden = new Set(exclude.flatMap((id) => [...descendantsOf(items, id)]));

  return (
    <EntityPicker
      items={treeRows(
        items.filter((item) => !hidden.has(item.id)),
        search,
      )}
      itemKey={(row) => ({ id: row.id, label: row.name })}
      renderItem={(row) => <TreeName row={row} />}
      value={value}
      onValueChange={onValueChange}
      multiple={multiple}
      keepOrder
      loading={loading}
      error={error}
      onSearchChange={setSearch}
      searchPlaceholder={t('Search')}
      noneLabel={noneLabel && t(noneLabel)}
    />
  );
};

/** One record's parent, or none, picked from the others as a searchable tree. */
export const TreeSelect = ({
  label,
  items,
  value,
  onChange,
  noneLabel,
  exclude,
}: {
  /** English source text. */
  label: string;
  items: TreeCategory[];
  value: string | null;
  onChange: (id: string | null) => void;
  /** English source text, shown while none is picked. */
  noneLabel: string;
  exclude?: string[];
}) => {
  const t = useT();
  const ownName = useOwnName(label);
  const [open, setOpen] = useState(false);
  const current = items.find((item) => item.id === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Combobox.Trigger variant="bordered" className="min-w-0 justify-start">
        {ownName && <span className="sr-only">{ownName}: </span>}
        <span className="truncate">{current ? current.name : t(noneLabel)}</span>
      </Combobox.Trigger>
      <Combobox.Content className="w-(--anchor-width) min-w-64" aria-label={t(label)}>
        <TreeList
          items={items}
          value={current ? [current.id] : []}
          onValueChange={(ids) => {
            onChange(ids[0] ?? null);
            setOpen(false);
          }}
          noneLabel={noneLabel}
          exclude={exclude}
        />
      </Combobox.Content>
    </Popover>
  );
};
