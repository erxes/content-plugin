import {
  IconCategory,
  IconCircleDashed,
  IconLayoutList,
  IconStar,
  IconTags,
  IconUser,
} from '@tabler/icons-react';
import { type FilterField, languageField, ListFilter } from '~/components/list/ListFilter.tsx';
import { humanize } from '~/lib/format.ts';
import { POST_STATUSES } from '~/lib/posts.ts';
import { useTerms } from '~/lib/terms.ts';
import type { Website } from '~/lib/types.ts';

/** The filter keys besides search, so the list knows when it is narrowed. */
export const POST_FILTER_KEYS = [
  'status',
  'type',
  'category',
  'tag',
  'author',
  'featured',
  'language',
];

/** Search, status, type, category, tag, author, featured and language. */
export const PostsFilter = ({
  website,
  total,
}: {
  website: Website | undefined;
  total?: number;
}) => {
  const { types, categories, tags } = useTerms(website?.id ?? '');
  const fields: FilterField[] = [
    {
      key: 'status',
      label: 'Status',
      icon: IconCircleDashed,
      options: POST_STATUSES.map((value) => ({ value, label: humanize(value) })),
    },
    {
      key: 'type',
      label: 'Type',
      icon: IconLayoutList,
      options: [
        { value: 'post', label: 'Post' },
        ...types.map((item) => ({ value: item.code, label: item.label })),
      ],
    },
    {
      key: 'category',
      label: 'Category',
      icon: IconCategory,
      options: categories.map((item) => ({ value: item.id, label: item.name })),
    },
    {
      key: 'tag',
      label: 'Tag',
      icon: IconTags,
      options: tags.map((item) => ({ value: item.id, label: item.name })),
    },
    { key: 'author', label: 'Author', icon: IconUser },
    {
      key: 'featured',
      label: 'Featured',
      icon: IconStar,
      options: [
        { value: 'yes', label: 'Featured' },
        { value: 'no', label: 'Not featured' },
      ],
    },
    ...languageField(website),
  ];

  return <ListFilter id="posts" fields={fields} total={total} />;
};
