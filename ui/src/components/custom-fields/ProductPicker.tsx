import { productSearchQueries } from '@erxes/core-contract/client';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Combobox, EntityPicker, Popover } from 'erxes-ui';
import { useDeferredValue, useState } from 'react';
import { useT } from '~/i18n/i18n.ts';

/**
 * Picks products from the organisation's catalogue in core, in a popover that searches as you
 * type, as the website's category and tag pickers do. The picked ones show by name, archived
 * ones too.
 */
export const ProductPicker = ({
  id,
  label,
  value,
  onChange,
}: {
  id?: string;
  /** Already translated: what the popover's list is called. */
  label: string;
  value: string[];
  onChange: (value: string[]) => void;
}) => {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const term = useDeferredValue(search.trim());

  const found = useQuery({
    ...productSearchQueries.search(term || undefined),
    enabled: open,
    placeholderData: keepPreviousData,
  });

  const picked = useQuery({ ...productSearchQueries.byIds(value), enabled: value.length > 0 });
  const pickedProducts = picked.data?.data ?? [];

  // The picked ones first, so they stay in the list whatever is searched.
  const items = [
    ...pickedProducts,
    ...(found.data?.data ?? []).filter((product) => !value.includes(product.id)),
  ];

  const names = value.map((item) => pickedProducts.find((product) => product.id === item)?.name);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Combobox.Trigger id={id} variant="bordered" className="min-w-0 justify-start">
        <Combobox.Value
          value={names.every(Boolean) && names.length ? names.join(', ') : undefined}
          loading={value.length > 0 && !names.every(Boolean)}
          placeholder={t('Pick products')}
        />
      </Combobox.Trigger>
      <Combobox.Content className="w-(--anchor-width) min-w-64" aria-label={label}>
        <EntityPicker
          items={items}
          itemKey={(product) => ({ id: product.id, label: product.name })}
          value={value}
          onValueChange={onChange}
          multiple
          loading={found.isPending}
          error={found.error}
          onSearchChange={setSearch}
          searchPlaceholder={t('Search')}
        />
      </Combobox.Content>
    </Popover>
  );
};
