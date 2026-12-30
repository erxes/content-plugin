import { memberQueries } from '@erxes/core-contract/client';
import type { Icon } from '@tabler/icons-react';
import { ListFilter, type TListFilterField, ViewBar } from 'erxes-ui';
import type { ReactNode } from 'react';
import { useT } from '~/i18n/i18n.ts';
import type { Website } from '~/lib/types.ts';
import { LanguagePicker } from './LanguagePicker.tsx';

/** A field a list narrows by, labels in English source text; the list's API applies its rules. */
export interface ListField {
  path: `subject.${string}`;
  label: string;
  type: TListFilterField['type'];
  icon?: Icon;
  options?: { value: string; label: string }[];
}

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
  comments: 'content:comments',
  redirects: 'content:redirects',
  media: 'content:media',
  trash: 'content:trash',
  activity: 'content:activity',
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
  language,
  display,
}: {
  id: keyof typeof LISTS;
  /** English source text. */
  allLabel: string;
  fields: ListField[];
  /** Rows that match; undefined while they load. */
  total?: number;
  /** More rows than are loaded. */
  capped?: boolean;
  /** A list read in one of the website's languages: its picker, and the language the rows came in. */
  language?: { website: Website | undefined; shown?: string };
  /** The list's `DisplayMenu`, for one that shows its rows in more than one way. */
  display?: ReactNode;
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
      >
        {language?.website && language.website.languages.length > 1 && (
          <LanguagePicker website={language.website} shown={language.shown} />
        )}
        {display}
      </ListFilter>
    </ViewBar>
  );
};
