import { IconChevronDown, IconChevronRight, IconSearch } from '@tabler/icons-react';
import { Button, Checkbox, InputGroup } from 'erxes-ui';
import { useState } from 'react';
import { FormField } from '~/components/FormFields.tsx';
import { useT } from '~/i18n/i18n.ts';
import { categoryTree, type TreeCategory, type TreeNode } from '~/lib/categoryTree.ts';
import { useTerms } from '~/lib/terms.ts';

/** Past this many categories the tree gets a search box. */
const SEARCH_FROM = 8;

interface BranchProps {
  nodes: TreeNode[];
  value: string[];
  onToggle: (id: string, checked: boolean) => void;
  /** Folded parents; null while searching, so every match shows. */
  folded: Set<string> | null;
  onFold: (id: string) => void;
}

/** One level of the tree; each parent's children sit indented below it. */
const Branch = ({ nodes, value, onToggle, folded, onFold }: BranchProps) => {
  const t = useT();

  return nodes.map((node) => {
    const open = !folded?.has(node.id);

    return (
      <li key={node.id}>
        <div className="flex items-center gap-1 rounded-sm hover:bg-accent">
          {node.children.length > 0 && folded ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-6 shrink-0"
              aria-label={t(open ? 'Hide {{name}}' : 'Show {{name}}', { name: node.name })}
              aria-expanded={open}
              onClick={() => onFold(node.id)}
            >
              {open ? <IconChevronDown /> : <IconChevronRight />}
            </Button>
          ) : (
            <span className="size-6 shrink-0" />
          )}
          <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-1.5 pr-2 text-sm">
            <Checkbox
              aria-label={node.name}
              checked={value.includes(node.id)}
              onCheckedChange={(checked) => onToggle(node.id, checked)}
            />
            <span className="truncate">{node.name}</span>
          </label>
        </div>
        {node.children.length > 0 && open && (
          <ul className="pl-5">
            <Branch
              nodes={node.children}
              value={value}
              onToggle={onToggle}
              folded={folded}
              onFold={onFold}
            />
          </ul>
        )}
      </li>
    );
  });
};

const Search = ({ value, onChange }: { value: string; onChange: (value: string) => void }) => {
  const t = useT();

  return (
    <InputGroup>
      <InputGroup.Addon>
        <IconSearch />
      </InputGroup.Addon>
      <InputGroup.Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={t('Find a category')}
        aria-label={t('Find a category')}
      />
    </InputGroup>
  );
};

/**
 * Categories as a tree of checkboxes, each parent foldable, in a box that scrolls past a dozen
 * lines. Picked ids the list doesn't have, such as categories outside a limited member's own,
 * stay picked unseen.
 */
const CategoryTree = ({
  categories,
  value,
  onChange,
}: {
  categories: TreeCategory[];
  value: string[];
  onChange: (value: string[]) => void;
}) => {
  const t = useT();
  const [search, setSearch] = useState('');
  const [folded, setFolded] = useState(() => new Set<string>());
  const shown = new Set(categories.map((category) => category.id));
  const picked = value.filter((id) => shown.has(id)).length;
  const nodes = categoryTree(categories, search);

  if (!categories.length) {
    return <p className="text-sm text-muted-foreground">{t('No categories yet.')}</p>;
  }

  const fold = (id: string) =>
    setFolded((before) => {
      const next = new Set(before);

      if (!next.delete(id)) next.add(id);

      return next;
    });

  return (
    <div className="flex flex-col gap-2">
      {categories.length > SEARCH_FROM && <Search value={search} onChange={setSearch} />}
      <ul className="max-h-80 overflow-y-auto rounded-md border p-1">
        <Branch
          nodes={nodes}
          value={value}
          onToggle={(id, checked) =>
            onChange(checked ? [...value, id] : value.filter((item) => item !== id))
          }
          folded={search.trim() ? null : folded}
          onFold={fold}
        />
        {!nodes.length && (
          <li className="p-2 text-sm text-muted-foreground">{t('Nothing found')}</li>
        )}
      </ul>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{t('{{picked}} picked', { picked })}</span>
        {picked > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onChange(value.filter((id) => !shown.has(id)))}
          >
            {t('Clear')}
          </Button>
        )}
      </div>
    </div>
  );
};

const idsOf = (value: unknown) =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

/** The form's `name` value, a list of category ids, as the website's category tree. */
export const CategoryTreeField = ({ name, websiteId }: { name: string; websiteId: string }) => {
  const { categories } = useTerms(websiteId);

  return (
    <FormField
      name={name}
      label="Categories"
      hideLabel
      render={(field) => (
        <CategoryTree
          categories={categories}
          value={idsOf(field.value)}
          onChange={field.onChange}
        />
      )}
    />
  );
};
