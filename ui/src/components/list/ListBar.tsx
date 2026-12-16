import { memberQueries } from '@erxes/core-contract/client';
import { type Icon, IconLanguage } from '@tabler/icons-react';
import { ListFilter, type TListFilterField, ViewBar } from 'erxes-ui';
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

/** Each list's saved views are kept under its record type in core. */
const LISTS = {
  posts: 'content:posts',
  pages: 'content:pages',
  websites: 'content:websites',
  tags: 'content:tags',
  categories: 'content:categories',
  menus: 'content:menus',
  'post-types': 'content:post_types',
  'field-groups': 'content:field_groups',
  banners: 'content:banners',
  trash: 'content:trash',
} as const;

/**
 * A list's one bar under its page header, as core's lists have it: the member's saved views as
 * tabs (`LISTS`), then core's filter (`F`) on `fields`, its chips and the record count.
 * A `member` field picks from the organisation's members.
 */
export const ListBar = ({
  id,
  allLabel,
  fields,
  total,
  capped = false,
}: {
  id: keyof typeof LISTS;
  /** English source text. */
  allLabel: string;
  fields: ListField[];
  /** Rows that match; undefined while they load. */
  total?: number;
  /** More rows than are loaded. */
  capped?: boolean;
}) => {
  const t = useT();
  const recordType = LISTS[id];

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
        members={memberQueries}
        totalCount={total}
        totalCapped={capped}
      />
    </ViewBar>
  );
};
