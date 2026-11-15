import {
  IconCalendar,
  IconCalendarCheck,
  IconCategory,
  IconCircleDashed,
  IconLayoutList,
  IconLetterCase,
  IconStar,
  IconTags,
  IconUser,
} from '@tabler/icons-react';
import { languageField, type ListField } from '~/components/list/ListBar.tsx';
import { humanize } from '~/lib/format.ts';
import { POST_STATUSES } from '~/lib/posts.ts';
import { useTerms } from '~/lib/terms.ts';
import type { Website } from '~/lib/types.ts';

/**
 * What the bar narrows posts by, the API applying each (`posts.list`): title, status, type,
 * category, tag, author, featured, dates, and the language the list reads.
 */
export const usePostFields = (website: Website | undefined): ListField[] => {
  const { types, categories, tags } = useTerms(website?.id ?? '');

  return [
    { path: 'subject.title', label: 'Title', type: 'text', icon: IconLetterCase },
    {
      path: 'subject.status',
      label: 'Status',
      type: 'select',
      icon: IconCircleDashed,
      options: POST_STATUSES.map((value) => ({ value, label: humanize(value) })),
    },
    {
      path: 'subject.type',
      label: 'Type',
      type: 'select',
      icon: IconLayoutList,
      options: [
        { value: 'post', label: 'Post' },
        ...types.map((item) => ({ value: item.id, label: item.label })),
      ],
    },
    {
      path: 'subject.categoryIds',
      label: 'Category',
      type: 'select',
      icon: IconCategory,
      options: categories.map((item) => ({ value: item.id, label: item.name })),
    },
    {
      path: 'subject.tagIds',
      label: 'Tag',
      type: 'select',
      icon: IconTags,
      options: tags.map((item) => ({ value: item.id, label: item.name })),
    },
    { path: 'subject.authorId', label: 'Author', type: 'member', icon: IconUser },
    { path: 'subject.featured', label: 'Featured', type: 'boolean', icon: IconStar },
    { path: 'subject.publishedAt', label: 'Published', type: 'date', icon: IconCalendarCheck },
    { path: 'subject.updatedAt', label: 'Updated', type: 'date', icon: IconCalendar },
    ...languageField(website),
  ];
};
