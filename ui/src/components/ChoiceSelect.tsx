import { Combobox, Command, Popover, RecordTableInlineCell, Select } from 'erxes-ui';
import { use, useState } from 'react';
import { useT } from '~/i18n/i18n.ts';

export interface Choice<T extends string> {
  value: T;
  label: string;
}

type Props<T extends string> = {
  label: string;
  value: T;
  choices: Choice<T>[];
  onChange: (value: T) => void;
  /** English source text, shown while nothing is picked. */
  placeholder?: string;
};

/**
 * The trigger's own name, which only a select outside a form row needs: inside one, core names
 * the trigger by the row's label and then its value, so its own would say the label twice.
 */
export const useOwnName = (label: string) => {
  const t = useT();

  return use(RecordTableInlineCell.LabelledBy) ? undefined : t(label);
};

/** Past this many choices the list gets a search box, as a category's parent among many. */
const SEARCH_FROM = 8;

/** A long list in a popover with a search box: type to narrow it, Enter picks. */
const SearchableSelect = <T extends string>({
  label,
  value,
  choices,
  onChange,
  placeholder,
}: Props<T>) => {
  const t = useT();
  const ownName = useOwnName(label);
  const [open, setOpen] = useState(false);
  const current = choices.find((choice) => choice.value === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Combobox.Trigger variant="bordered" className="min-w-0 justify-start">
        {ownName && <span className="sr-only">{ownName}: </span>}
        <span className="truncate">
          {current ? t(current.label) : placeholder ? t(placeholder) : ''}
        </span>
      </Combobox.Trigger>
      <Combobox.Content className="w-(--anchor-width) min-w-56" aria-label={t(label)}>
        <Command>
          <Command.Input placeholder={t('Search')} focusOnMount />
          <Command.List>
            <Combobox.Empty>{t('No matches')}</Combobox.Empty>
            {choices.map((choice) => (
              <Command.Item
                key={choice.value}
                value={`${t(choice.label)} ${choice.value}`}
                onSelect={() => {
                  onChange(choice.value);
                  setOpen(false);
                }}
              >
                <span className="truncate">{t(choice.label)}</span>
                <Combobox.Check checked={choice.value === value} />
              </Command.Item>
            ))}
          </Command.List>
        </Command>
      </Combobox.Content>
    </Popover>
  );
};

/**
 * One of a fixed set of values; the change arrives already narrowed. A long set is searchable.
 */
export const ChoiceSelect = <T extends string>(props: Props<T>) => {
  const t = useT();
  const ownName = useOwnName(props.label);
  const { value, choices, onChange, placeholder } = props;

  if (choices.length > SEARCH_FROM) return <SearchableSelect {...props} />;

  return (
    <Select
      value={value}
      onValueChange={(next) => {
        const found = choices.find((choice) => choice.value === next);

        if (found) onChange(found.value);
      }}
    >
      <Select.Trigger variant="bordered" aria-label={ownName}>
        <Select.Value placeholder={placeholder && t(placeholder)} />
      </Select.Trigger>
      <Select.Content>
        {choices.map((choice) => (
          <Select.Item key={choice.value} value={choice.value}>
            {t(choice.label)}
          </Select.Item>
        ))}
      </Select.Content>
    </Select>
  );
};
