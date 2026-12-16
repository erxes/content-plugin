import { MultipleSelector } from 'erxes-ui';
import { useId } from 'react';
import { useT } from '~/i18n/i18n.ts';

export interface PickItem {
  value: string;
  label: string;
}

/**
 * Picks several values from a list; `creatable` also takes typed text, such as a new tag. A
 * picker outside a labelled form field gives `label`, its name for screen readers.
 */
export const MultiPick = ({
  id,
  label,
  items,
  value,
  onChange,
  placeholder,
  creatable,
  className,
}: {
  id?: string;
  /** English source text. */
  label?: string;
  items: PickItem[];
  value: string[];
  onChange: (value: string[]) => void;
  placeholder: string;
  creatable?: boolean;
  className?: string;
}) => {
  const t = useT();
  const ownId = useId();
  const inputId = id ?? ownId;
  const labelOf = (item: string) => items.find((option) => option.value === item)?.label ?? item;

  const picker = (
    <MultipleSelector
      id={inputId}
      className={className}
      options={items}
      value={value.map((item) => ({ value: item, label: labelOf(item) }))}
      onChange={(options) => onChange(options.map((option) => option.value))}
      placeholder={t(placeholder)}
      hidePlaceholderWhenSelected
      creatable={creatable}
      emptyIndicator={
        <p className="p-2 text-center text-sm text-muted-foreground">{t('Nothing found')}</p>
      }
    />
  );

  return label ? (
    <>
      <label htmlFor={inputId} className="sr-only">
        {t(label)}
      </label>
      {picker}
    </>
  ) : (
    picker
  );
};
