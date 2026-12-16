import {
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconChevronDown,
  IconChevronRight,
  IconPlus,
  IconSearch,
} from '@tabler/icons-react';
import { Button, Checkbox, InputGroup } from 'erxes-ui';
import { useState } from 'react';
import { FormField } from '~/components/FormFields.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useAccess } from '~/lib/access.tsx';
import { categoryTree, type TreeCategory, type TreeNode } from '~/lib/categoryTree.ts';
import { useTerms } from '~/lib/terms.ts';
import { CategoryCreate } from './CategoryCreate.tsx';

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
            {node.postCount !== undefined && (
              <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                {node.postCount}
              </span>
            )}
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

/** Search, then the buttons that grow the list and add a category. */
const TreeBar = ({
  search,
  onSearch,
  tall,
  onTall,
  onNew,
}: {
  search: string;
  onSearch: (value: string) => void;
  tall: boolean;
  onTall: () => void;
  onNew?: () => void;
}) => {
  const t = useT();

  return (
    <div className="flex items-center gap-1">
      <div className="min-w-0 flex-1">
        <Search value={search} onChange={onSearch} />
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={t(tall ? 'Show less' : 'Show all')}
        aria-pressed={tall}
        onClick={onTall}
      >
        {tall ? <IconArrowsMinimize /> : <IconArrowsMaximize />}
      </Button>
      {onNew && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t('New category')}
          onClick={onNew}
        >
          <IconPlus />
        </Button>
      )}
    </div>
  );
};

/** How many are picked, and Clear. */
const Picked = ({ picked, onClear }: { picked: number; onClear: () => void }) => {
  const t = useT();

  return (
    <div className="flex items-center justify-between text-xs text-muted-foreground">
      <span>{t('{{picked}} picked', { picked })}</span>
      {picked > 0 && (
        <Button type="button" variant="ghost" size="sm" onClick={onClear}>
          {t('Clear')}
        </Button>
      )}
    </div>
  );
};

const useFolds = () => {
  const [folded, setFolded] = useState(() => new Set<string>());

  const fold = (id: string) =>
    setFolded((before) => {
      const next = new Set(before);

      if (!next.delete(id)) next.add(id);

      return next;
    });

  return { folded, fold };
};

/**
 * Categories as a tree of checkboxes with their post counts, each parent foldable, under a
 * search box. The list scrolls past a dozen lines, or grows to show them all; a member who
 * manages the website adds a category here, and it comes back picked. Picked ids the list
 * doesn't have, such as categories outside a limited member's own, stay picked unseen.
 */
export const CategoryTree = ({
  websiteId,
  categories,
  value,
  onChange,
}: {
  websiteId: string;
  categories: TreeCategory[];
  value: string[];
  onChange: (value: string[]) => void;
}) => {
  const t = useT();
  const { can } = useAccess();
  const [search, setSearch] = useState('');
  const [tall, setTall] = useState(false);
  const [adding, setAdding] = useState(false);
  const { folded, fold } = useFolds();
  const shown = new Set(categories.map((category) => category.id));
  const nodes = categoryTree(categories, search);

  return (
    <div className="flex flex-col gap-2">
      <TreeBar
        search={search}
        onSearch={setSearch}
        tall={tall}
        onTall={() => setTall(!tall)}
        onNew={can('website.manage') && !adding ? () => setAdding(true) : undefined}
      />
      {adding && (
        <CategoryCreate
          websiteId={websiteId}
          categories={categories}
          initialName={search.trim()}
          onCreated={(id) => {
            setSearch('');
            onChange([...value, id]);
          }}
          onClose={() => setAdding(false)}
        />
      )}
      <ul className={`overflow-y-auto rounded-md border p-1 ${tall ? '' : 'max-h-80'}`}>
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
          <li className="p-2 text-sm text-muted-foreground">
            {t(categories.length ? 'Nothing found' : 'No categories yet.')}
          </li>
        )}
      </ul>
      <Picked
        picked={value.filter((id) => shown.has(id)).length}
        onClear={() => onChange(value.filter((id) => !shown.has(id)))}
      />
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
          websiteId={websiteId}
          categories={categories}
          value={idsOf(field.value)}
          onChange={field.onChange}
        />
      )}
    />
  );
};
