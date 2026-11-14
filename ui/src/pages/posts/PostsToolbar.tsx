import { ChoiceSelect } from '../../components/ChoiceSelect.tsx';
import { FilterTabs } from '../../components/FilterTabs.tsx';
import { LanguageSelect } from '../../components/LanguageSelect.tsx';
import { SearchInput } from '../../components/SearchInput.tsx';
import { humanize } from '../../lib/format.ts';
import { useT } from '../../lib/i18n.ts';
import { POST_STATUSES } from '../../lib/posts.ts';
import { useTerms } from '../../lib/terms.ts';
import type { Website } from '../../lib/types.ts';
import { ALL, type PostFilters } from './usePosts.ts';

const STATUS_TABS = [ALL, ...POST_STATUSES].map((value) => ({
  value,
  label: value === ALL ? 'All' : humanize(value),
}));

/** Search, status, type, category and language over the posts list. */
export const PostsToolbar = ({
  website,
  filters,
  language,
}: {
  website: Website | undefined;
  filters: PostFilters;
  /** The language the list is in. */
  language: string;
}) => {
  const t = useT();
  const { types, categories } = useTerms(website?.id ?? '');
  const { search, status, type, categoryId } = filters.values;
  const typeChoices = [
    { value: ALL, label: 'All types' },
    { value: 'post', label: 'Post' },
    ...types.map((item) => ({ value: item.code, label: item.label })),
  ];
  const categoryChoices = [
    { value: ALL, label: 'All categories' },
    ...categories.map((item) => ({ value: item.id, label: item.name })),
  ];

  return (
    <>
      <SearchInput value={search} onChange={filters.setSearch} className="w-56" />
      <FilterTabs
        label={t('Status')}
        options={STATUS_TABS}
        value={status}
        onChange={filters.setStatus}
      />
      <div className="w-40">
        <ChoiceSelect label="Type" value={type} choices={typeChoices} onChange={filters.setType} />
      </div>
      <div className="w-44">
        <ChoiceSelect
          label="Category"
          value={categoryId}
          choices={categoryChoices}
          onChange={filters.setCategoryId}
        />
      </div>
      <LanguageSelect
        languages={website?.languages ?? []}
        value={language}
        onChange={filters.setLanguage}
      />
    </>
  );
};
