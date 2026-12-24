import { keepPreviousData, useQueries, useQuery } from '@tanstack/react-query';
import { Combobox, EntityPicker, Form, Popover } from 'erxes-ui';
import { useDeferredValue, useState } from 'react';
import { useT } from '~/i18n/i18n.ts';
import { orpc } from '~/orpc.ts';
import { FormField } from './FormFields.tsx';
import type { PickItem } from './MultiPick.tsx';
import { TreeList } from './TreePicker.tsx';

/** What a picker finds on the website. */
export type TermKind = 'page' | 'post' | 'category' | 'tag';

/** Matches shown at a time; type to find the rest. */
const SHOWN = 20;

/** Picked ids are read in chunks of this many, within every list's page size. */
const CHUNK = 100;

const named = (rows: { id: string; name: string }[] = []) =>
  rows.map((row) => ({ value: row.id, label: row.name }));

const chunksOf = (ids: string[]) =>
  Array.from({ length: Math.ceil(ids.length / CHUNK) }, (_, n) =>
    ids.slice(n * CHUNK, (n + 1) * CHUNK),
  );

/** The names of the picked pages or tags, however many are picked. */
const usePickedNames = (websiteId: string, kind: TermKind, picked: string[]) =>
  useQueries({
    queries: chunksOf(kind === 'page' || kind === 'tag' ? picked : []).map((ids) =>
      kind === 'page'
        ? orpc.pages.list.queryOptions({
            input: { websiteId, ids, perPage: CHUNK },
            select: (list) => named(list.pages),
          })
        : orpc.tags.list.queryOptions({
            input: { websiteId, ids, perPage: CHUNK },
            select: (list) => named(list.tags),
          }),
    ),
    combine: (results) => results.flatMap((result) => result.data ?? []),
  });

/**
 * The website's records of `kind` matching `search`, as options, with the `picked` ones first so
 * their names show whatever is searched. Pages, posts and tags are searched on the server;
 * categories are read whole.
 */
export const useTermOptions = (
  websiteId: string,
  kind: TermKind,
  search: string,
  picked: string[],
) => {
  const term = useDeferredValue(search.trim()) || undefined;
  const live = { placeholderData: keepPreviousData };
  const pickedNames = usePickedNames(websiteId, kind, picked);

  const pages = useQuery({
    ...orpc.pages.list.queryOptions({ input: { websiteId, search: term, perPage: SHOWN } }),
    ...live,
    enabled: kind === 'page',
  });

  const posts = useQuery({
    ...orpc.posts.list.queryOptions({ input: { websiteId, search: term, perPage: SHOWN } }),
    ...live,
    enabled: kind === 'post',
  });

  const pickedPost = useQuery({
    ...orpc.posts.get.queryOptions({ input: { id: picked[0] ?? '' } }),
    enabled: kind === 'post' && Boolean(picked[0]),
  });

  const tags = useQuery({
    ...orpc.tags.list.queryOptions({ input: { websiteId, search: term, perPage: SHOWN } }),
    ...live,
    enabled: kind === 'tag',
  });

  const categories = useQuery({
    ...orpc.categories.list.queryOptions({ input: { websiteId, perPage: 1000 } }),
    enabled: kind === 'category',
  });

  const found = {
    page: [pickedNames, named(pages.data?.pages)],
    post: [
      pickedPost.data
        ? [{ value: pickedPost.data.post.id, label: pickedPost.data.post.title }]
        : [],
      (posts.data?.posts ?? []).map((row) => ({ value: row.id, label: row.title })),
    ],
    tag: [pickedNames, named(tags.data?.tags)],
    category: [named(categories.data?.categories)],
  }[kind];

  const query = { page: pages, post: posts, tag: tags, category: categories }[kind];
  const options: PickItem[] = [];

  for (const option of found.flat()) {
    if (!options.some((known) => known.value === option.value)) options.push(option);
  }

  return {
    options,
    /** Categories whole, to show as a tree; undefined for the other kinds. */
    categories: kind === 'category' ? (categories.data?.categories ?? []) : undefined,
    loading: query.isPending,
    error: query.error,
  };
};

/**
 * A term picker's list: categories as a searchable tree, the other kinds searched on the server.
 * `exclude` hides ids, such as the record itself.
 */
export const TermList = ({
  terms,
  value,
  onValueChange,
  multiple,
  onSearchChange,
  noneLabel,
  exclude,
}: {
  terms: ReturnType<typeof useTermOptions>;
  value: string[];
  onValueChange: (ids: string[]) => void;
  multiple?: boolean;
  onSearchChange: (search: string) => void;
  /** English source text: a first row that picks none. */
  noneLabel?: string;
  exclude?: string[];
}) => {
  const t = useT();
  const { options, categories, loading, error } = terms;
  const pick = { value, onValueChange, multiple, loading, error };

  if (categories) {
    return <TreeList items={categories} noneLabel={noneLabel} exclude={exclude} {...pick} />;
  }

  return (
    <EntityPicker
      items={options.filter((option) => !exclude?.includes(option.value))}
      itemKey={(option) => ({ id: option.value, label: option.label })}
      renderItem={(option) => (
        <span className="min-w-0 flex-1 truncate" title={option.label}>
          {option.label}
        </span>
      )}
      onSearchChange={onSearchChange}
      searchPlaceholder={t('Search')}
      noneLabel={noneLabel && t(noneLabel)}
      {...pick}
    />
  );
};

/**
 * Picks one or several of the website's pages, posts, categories or tags in a popover that
 * searches as you type, so a website with thousands works the same; categories show as a tree.
 * `noneLabel` adds a row that picks nothing; `exclude` hides ids, such as the record itself. A
 * picker outside a labelled form row gives `label`, its name for screen readers.
 */
export const TermPicker = ({
  id,
  label,
  websiteId,
  kind,
  value,
  onChange,
  multiple,
  placeholder,
  noneLabel,
  exclude,
}: {
  id?: string;
  /** English source text. */
  label?: string;
  websiteId: string;
  kind: TermKind;
  value: string[];
  onChange: (value: string[]) => void;
  multiple?: boolean;
  /** English source text. */
  placeholder: string;
  /** English source text. */
  noneLabel?: string;
  exclude?: string[];
}) => {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const terms = useTermOptions(websiteId, kind, search, value);
  const labels = value.map((item) => terms.options.find((option) => option.value === item)?.label);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Combobox.Trigger id={id} variant="bordered" className="min-w-0 justify-start">
        {label && <span className="sr-only">{t(label)}: </span>}
        <Combobox.Value
          value={labels.every(Boolean) ? labels.join(', ') : undefined}
          loading={value.length > 0 && !labels.every(Boolean)}
          placeholder={t(value.length ? placeholder : (noneLabel ?? placeholder))}
        />
      </Combobox.Trigger>
      <Combobox.Content className="w-(--anchor-width) min-w-64" aria-label={t(placeholder)}>
        <TermList
          terms={terms}
          value={value}
          onValueChange={(ids) => {
            onChange(ids);

            if (!multiple) setOpen(false);
          }}
          multiple={multiple}
          onSearchChange={setSearch}
          noneLabel={noneLabel}
          exclude={exclude}
        />
      </Combobox.Content>
    </Popover>
  );
};

/**
 * A form field holding ids of the website's `kind` (`categoryIds`, `tagIds`), or with `none` one
 * id, where `none.value` means none (a page's parent).
 */
export const TermPickField = ({
  name,
  label,
  websiteId,
  kind,
  placeholder,
  none,
  exclude,
}: {
  name: string;
  /** English source text. */
  label: string;
  websiteId: string;
  kind: TermKind;
  /** English source text. */
  placeholder: string;
  /** A single pick: the form value that means none, and its English label. */
  none?: { value: string; label: string };
  exclude?: string[];
}) => (
  <FormField
    name={name}
    label={label}
    render={(field) => {
      const many = Array.isArray(field.value)
        ? field.value.filter((item): item is string => typeof item === 'string')
        : [];

      const one =
        typeof field.value === 'string' && field.value !== none?.value ? [field.value] : [];

      return (
        <Form.Control>
          <TermPicker
            websiteId={websiteId}
            kind={kind}
            value={none ? one : many}
            onChange={(ids) => field.onChange(none ? (ids[0] ?? none.value) : ids)}
            multiple={!none}
            placeholder={placeholder}
            noneLabel={none?.label}
            exclude={exclude}
          />
        </Form.Control>
      );
    }}
  />
);
