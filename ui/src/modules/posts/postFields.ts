import {
  IconCalendar,
  IconCalendarCheck,
  IconCategory,
  IconCircleDashed,
  IconLayoutList,
  IconLetterCase,
  IconProgress,
  IconStar,
  IconTags,
  IconUser,
} from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { languageField, type ListField } from '~/components/list/ListBar.tsx';
import { humanize } from '~/lib/format.ts';
import { POST_STAGES, POST_STATUSES } from '~/lib/posts.ts';
import { STAGE_TEXT } from '@/reviews/StageBadge.tsx';
import { usePlainPosts, useTerms } from '~/lib/terms.ts';
import type { Website } from '~/lib/types.ts';
import { orpc } from '~/orpc.ts';
import { isNewsroom } from '~/lib/website.ts';
import { categoryOptions } from '~/lib/categoryTree.ts';

/**
 * What the bar narrows posts by, the API applying each (`posts.list`): title, status, stage (on a
 * news website), type,
 * category, tag (the first 1000 by name), author, featured, dates, and the language the list reads.
 */
export const usePostFields = (websiteId: string, website: Website | undefined): ListField[] => {
  const { types, categories } = useTerms(websiteId);
  const plain = usePlainPosts(websiteId);

  // Core's filter bar takes a fixed option list, so it offers the first tags by name.
  const tags =
    useQuery(orpc.tags.list.queryOptions({ input: { websiteId, perPage: 1000 } })).data?.tags ?? [];

  return [
    { path: 'subject.title', label: 'Title', type: 'text', icon: IconLetterCase },
    {
      path: 'subject.status',
      label: 'Status',
      type: 'select',
      icon: IconCircleDashed,
      options: POST_STATUSES.map((value) => ({ value, label: humanize(value) })),
    },
    // The newsroom's stages; a company's website has statuses only.
    ...(isNewsroom(website)
      ? [
          {
            path: 'subject.stage',
            label: 'Stage',
            type: 'select',
            icon: IconProgress,
            options: POST_STAGES.map((value) => ({ value, label: STAGE_TEXT[value] })),
          } satisfies ListField,
        ]
      : []),
    {
      path: 'subject.type',
      label: 'Type',
      type: 'select',
      icon: IconLayoutList,
      options: [
        ...(plain.allowed ? [{ value: 'post', label: 'Post' }] : []),
        ...types.map((item) => ({ value: item.id, label: item.label })),
      ],
    },
    {
      path: 'subject.categoryIds',
      label: 'Category',
      type: 'select',
      icon: IconCategory,
      options: categoryOptions(categories),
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
