import type { Icon } from '@tabler/icons-react';
import { Button, EntityPicker, Popover, Separator } from 'erxes-ui';
import { useState } from 'react';
import { type TermKind, useTermOptions } from '~/components/TermPicker.tsx';
import { useT } from '~/i18n/i18n.ts';

/** What changed between two picks, for a bulk add and remove. */
export const termChange = (before: string[], after: string[]) => ({
  add: after.filter((id) => !before.includes(id)),
  remove: before.filter((id) => !after.includes(id)),
});

/** The ids every one of the rows has. */
export const sharedIds = ([first, ...rest]: string[][]) =>
  (first ?? []).filter((id) => rest.every((ids) => ids.includes(id)));

/**
 * A selection bar button that picks the website's categories, tags or pages for the selected
 * rows, as core's customers bar picks tags: each pick changes the rows at once. With `multiple`
 * it shows what the rows share and toggles one at a time; otherwise it closes on the one picked.
 */
export const BulkTermPicker = ({
  websiteId,
  kind,
  icon: TermIcon,
  label,
  value = [],
  multiple,
  noneLabel,
  exclude = [],
  onChange,
}: {
  websiteId: string;
  kind: TermKind;
  icon: Icon;
  /** English source text. */
  label: string;
  /** The ids the selected rows share. */
  value?: string[];
  multiple?: boolean;
  /** English source text: a first row that picks none. */
  noneLabel?: string;
  exclude?: string[];
  onChange: (next: string[], before: string[]) => void;
}) => {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  // Quick picks build on each other until the saved rows come back with them.
  const [picked, setPicked] = useState(value);
  const [saved, setSaved] = useState(value);
  const { options, loading, error } = useTermOptions(websiteId, kind, search, picked);

  if (saved.join() !== value.join()) {
    setSaved(value);
    setPicked(value);
  }

  return (
    <>
      <Separator.Inline />
      <Popover open={open} onOpenChange={setOpen}>
        <Popover.Trigger render={<Button variant="secondary" />}>
          <TermIcon />
          {t(label)}
        </Popover.Trigger>
        <Popover.Content
          variant="flush"
          className="min-w-70"
          side="top"
          sideOffset={10}
          aria-label={t(label)}
        >
          <EntityPicker
            items={options.filter((option) => !exclude.includes(option.value))}
            itemKey={(option) => ({ id: option.value, label: option.label })}
            value={picked}
            onValueChange={(ids) => {
              onChange(ids, picked);

              if (multiple) setPicked(ids);
              else setOpen(false);
            }}
            multiple={multiple}
            loading={loading}
            error={error}
            onSearchChange={kind === 'category' ? undefined : setSearch}
            searchPlaceholder={t('Search')}
            noneLabel={noneLabel && t(noneLabel)}
          />
        </Popover.Content>
      </Popover>
    </>
  );
};
