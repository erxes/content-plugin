import { type Icon, IconLanguage } from '@tabler/icons-react';
import { ListFilter, type TListFilterField, useListFilterParams, ViewBar } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';
import { languageName } from '~/lib/format.ts';
import type { Website } from '~/lib/types.ts';

/** A field a list narrows by, labels in English source text; the list's API applies its rules. */
export interface ListField {
  path: `subject.${string}`;
  label: string;
  type: TListFilterField['type'];
  icon?: Icon;
  options?: { value: string; label: string }[];
}

/**
 * The filter bar's conditions and search for the list's query (`filter`, `search`), and whether
 * any applies, so an empty list says nothing matches.
 */
export const useListQuery = () => {
  const params = useListFilterParams();

  return { ...params, filtered: Boolean(params.filter ?? params.search) };
};

/**
 * The website's languages as a field, or none for a single-language website: the list reads
 * its rows in the language picked.
 */
export const languageField = (website: Website | undefined): ListField[] =>
  website && website.languages.length > 1
    ? [
        {
          path: 'subject.language',
          label: 'Language',
          type: 'select',
          icon: IconLanguage,
          options: website.languages.map((code) => ({ value: code, label: languageName(code) })),
        },
      ]
    : [];

/**
 * A list's one bar under its page header, as core's lists have it: the member's saved views as
 * tabs (`content:<id>`), then core's filter (`F`) on `fields`, its chips and the record count.
 */
export const ListBar = ({
  id,
  allLabel,
  fields,
  total,
  capped = false,
}: {
  /** Unique per list. */
  id: string;
  /** English source text. */
  allLabel: string;
  fields: ListField[];
  /** Rows that match; undefined while they load. */
  total?: number;
  /** More rows than are loaded. */
  capped?: boolean;
}) => {
  const t = useT();
  // Saved views are kept per list: `content:orders`.
  const recordType = `content:${id.replaceAll('-', '_')}` as const;

  return (
    <ViewBar recordType={recordType} allLabel={t(allLabel)}>
      <ListFilter
        id={`content-${id}`}
        recordType={recordType}
        fields={fields.map((field) => ({
          ...field,
          label: t(field.label),
          options: field.options?.map((option) => ({ ...option, label: t(option.label) })),
        }))}
        totalCount={total}
        totalCapped={capped}
      />
    </ViewBar>
  );
};
