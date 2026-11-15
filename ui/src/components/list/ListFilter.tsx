import { memberQueries } from '@erxes/core-contract/client';
import { type Icon, IconFilter2, IconLanguage, IconSearch } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import {
  Button,
  Combobox,
  Command,
  EntityPicker,
  Filter,
  MemberInline,
  memberName,
  Popover,
  useFilterContext,
} from 'erxes-ui';
import { parseAsString, useQueryState, useQueryStates } from 'nuqs';
import { languageName } from '~/lib/format.ts';
import { useT } from '~/i18n/i18n.ts';
import type { Website } from '~/lib/types.ts';

export interface FilterOption {
  value: string;
  /** English source text. */
  label: string;
  count?: number;
}

/** One field the filter menu offers; its value lives in the address under `key`. */
export interface FilterField {
  key: string;
  /** English source text. */
  label: string;
  icon: Icon;
  /** A pick from these. Without options, the field is a team member. */
  options?: FilterOption[];
}

/** The website's languages as a field, or none for a single-language website. */
export const languageField = (website: Website | undefined): FilterField[] =>
  website && website.languages.length > 1
    ? [
        {
          key: 'language',
          label: 'Language',
          icon: IconLanguage,
          options: website.languages.map((code) => ({ value: code, label: languageName(code) })),
        },
      ]
    : [];

/** The search text, under core's `searchValue`. */
export const useSearchParam = () => useQueryState('searchValue')[0] ?? undefined;

/** For lists loaded whole: whether any of `values` holds the search text. */
export const matchesSearch = (search: string | undefined, ...values: string[]) =>
  !search || values.some((value) => value.toLowerCase().includes(search.toLowerCase()));

const OptionsMenu = ({ field }: { field: FilterField }) => {
  const t = useT();
  const { resetFilterState } = useFilterContext();
  const [value, setValue] = useQueryState(field.key);

  return (
    <Command>
      <Filter.CommandInput placeholder={t('Search')} focusOnMount />
      <Command.List>
        {(field.options ?? []).map((option) => (
          <Command.Item
            key={option.value}
            value={`${option.value} ${t(option.label)}`}
            checked={option.value === value}
            onSelect={() => {
              void setValue(option.value);
              resetFilterState();
            }}
          >
            {t(option.label)}
            {option.count !== undefined && (
              <span className="ml-auto text-xs tabular-nums text-muted-foreground">
                {option.count}
              </span>
            )}
          </Command.Item>
        ))}
      </Command.List>
    </Command>
  );
};

const MemberMenu = ({ field }: { field: FilterField }) => {
  const { resetFilterState } = useFilterContext();
  const [value, setValue] = useQueryState(field.key);
  const team = useQuery(memberQueries.team);

  return (
    <EntityPicker
      items={team.data?.data ?? []}
      itemKey={(member) => ({ id: member.id, label: `${memberName(member)} ${member.email}` })}
      renderItem={(member) => <MemberInline memberId={member.id} members={memberQueries} />}
      value={value ? [value] : []}
      onValueChange={([id]) => {
        void setValue(id ?? null);
        resetFilterState();
      }}
      loading={team.isPending}
      error={team.error}
    />
  );
};

/** An applied field as a chip: its value reopens the field's menu, ✕ clears it. */
const FieldChip = ({ field }: { field: FilterField }) => {
  const t = useT();
  const { setOpen, setView } = useFilterContext();
  const [value] = useQueryState(field.key);
  const option = field.options?.find((candidate) => candidate.value === value);
  const FieldIcon = field.icon;

  return (
    <Filter.BarItem queryKey={field.key}>
      <Filter.BarName>
        <FieldIcon />
        {t(field.label)}
      </Filter.BarName>
      <Filter.BarButton
        onClick={() => {
          setView(field.key);
          setOpen(true);
        }}
      >
        {field.options ? (
          t(option?.label ?? value ?? '')
        ) : (
          <MemberInline memberId={value} members={memberQueries} />
        )}
      </Filter.BarButton>
    </Filter.BarItem>
  );
};

const SearchChip = () => {
  const t = useT();
  const search = useSearchParam();

  return (
    <Filter.BarItem queryKey="searchValue">
      <Filter.BarName>
        <IconSearch />
        {t('Search')}
      </Filter.BarName>
      <Filter.BarButton filterKey="searchValue" inDialog>
        {search}
      </Filter.BarButton>
    </Filter.BarItem>
  );
};

/** How many of the fields, search included, have a value in the address. */
const useAppliedCount = (keys: string[]) => {
  const [values] = useQueryStates(
    Object.fromEntries(['searchValue', ...keys].map((key) => [key, parseAsString])),
  );

  return Object.values(values).filter(Boolean).length;
};

/** Whether search or any of these filters narrows the list, so an empty list says nothing matches. */
export const useFiltered = (keys: string[] = []) => useAppliedCount(keys) > 0;

/**
 * A list's filter bar, as core's lists show it: each applied filter is a chip,
 * the row count, then the filter button, whose menu offers search and every
 * field. Values live in the address, so links and reloads keep them.
 */
export const ListFilter = ({
  id,
  fields,
  total,
}: {
  /** Unique per list. */
  id: string;
  fields: FilterField[];
  /** Rows the list holds after filtering. */
  total?: number;
}) => {
  const t = useT();
  const applied = useAppliedCount(fields.map((field) => field.key));

  return (
    <Filter id={`content-${id}-filter`}>
      <Filter.Bar className="min-w-0 flex-1 flex-nowrap justify-end">
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-1 hide-scroll">
          <SearchChip />
          {fields.map((field) => (
            <FieldChip key={field.key} field={field} />
          ))}
        </div>
        {total !== undefined && (
          <span className="hidden shrink-0 whitespace-nowrap px-1 text-xs tabular-nums text-muted-foreground md:inline">
            {t('{{total}} records', { total })}
          </span>
        )}
        <div aria-hidden className="mx-1 h-4 w-px shrink-0 bg-border" />
        <Filter.Popover scope={`content-${id}`}>
          <Popover.Trigger
            render={
              <Button
                size="sm"
                aria-label={t('Filter')}
                variant={applied ? 'secondary' : 'ghost'}
                className="h-7 min-w-7"
              />
            }
          >
            <IconFilter2 className="size-4" />
            {applied > 0 && <span className="text-xs tabular-nums">{applied}</span>}
          </Popover.Trigger>
          <Combobox.Content align="end" className="w-72">
            <Filter.View>
              <Command>
                <Filter.CommandInput
                  placeholder={t('Filter by…')}
                  variant="secondary"
                  focusOnMount
                />
                <Command.List className="max-h-popup">
                  <Command.Empty>{t('No match')}</Command.Empty>
                  <Filter.Item value="searchValue" keywords={[t('Search')]} inDialog>
                    <IconSearch />
                    {t('Search')}
                  </Filter.Item>
                  {fields.map(({ key, label, icon: FieldIcon }) => (
                    <Filter.Item key={key} value={key} keywords={[t(label)]}>
                      <FieldIcon />
                      <span className="truncate">{t(label)}</span>
                    </Filter.Item>
                  ))}
                </Command.List>
              </Command>
            </Filter.View>
            {fields.map((field) => (
              <Filter.View key={field.key} filterKey={field.key}>
                {field.options ? <OptionsMenu field={field} /> : <MemberMenu field={field} />}
              </Filter.View>
            ))}
          </Combobox.Content>
        </Filter.Popover>
        <Filter.Dialog>
          <Filter.View filterKey="searchValue" inDialog>
            <Filter.DialogStringView filterKey="searchValue" />
          </Filter.View>
        </Filter.Dialog>
      </Filter.Bar>
    </Filter>
  );
};
