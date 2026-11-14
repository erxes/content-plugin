import {
  IconCategory,
  IconLanguage,
  IconPencil,
  IconToggleLeft,
  IconTrash,
} from '@tabler/icons-react';
import { useMutation } from '@tanstack/react-query';
import { type RowAction, RowMenu } from '../../components/RowMenu.tsx';
import { EmptyState } from '../../components/States.tsx';
import { StatusBadge } from '../../components/StatusBadge.tsx';
import { useAccess } from '../../lib/access.tsx';
import { useT } from '../../lib/i18n.ts';
import { flattenTree } from '../../lib/tree.ts';
import { useCrud } from '../../lib/useCrud.ts';
import { orpc } from '../../orpc.ts';
import type { Category } from './CategoryDialog.tsx';

/** Categories indented under their parents, each with its actions. */
export const CategoryTree = ({
  categories,
  translatable,
  onEdit,
  onTranslate,
}: {
  categories: Category[];
  translatable: boolean;
  onEdit: (category: Category) => void;
  onTranslate: (category: Category) => void;
}) => {
  const t = useT();
  const { can } = useAccess();
  const crud = useCrud(orpc.categories.key());
  const toggle = useMutation(orpc.categories.toggleStatus.mutationOptions(crud));
  const remove = useMutation(orpc.categories.remove.mutationOptions(crud));
  const actions = (category: Category): RowAction[] => [
    { label: 'Edit', icon: IconPencil, onClick: () => onEdit(category) },
    ...(translatable
      ? [{ label: 'Translations', icon: IconLanguage, onClick: () => onTranslate(category) }]
      : []),
    {
      label: category.status === 'active' ? 'Deactivate' : 'Activate',
      icon: IconToggleLeft,
      onClick: () => toggle.mutate({ id: category.id }),
    },
    {
      label: 'Delete',
      icon: IconTrash,
      destructive: true,
      onClick: () =>
        void crud
          .confirmDelete(
            category.name,
            'Posts lose this category; the ones under it move to the top level.',
          )
          .then(() => remove.mutate({ id: category.id })),
    },
  ];

  if (!categories.length) return <EmptyState icon={IconCategory} title={t('No categories yet')} />;

  return (
    <ul className="divide-y text-sm">
      {flattenTree(categories).map((category) => (
        <li key={category.id} className="flex items-center gap-3 px-3 py-2">
          {can('website.manage') && <RowMenu name={category.name} actions={actions(category)} />}
          <span
            className="flex-1 font-medium"
            style={{ paddingLeft: `${category.depth * 1.25}rem` }}
          >
            {category.name}
          </span>
          <span className="font-mono text-xs text-muted-foreground">{category.slug}</span>
          <StatusBadge status={category.status} />
        </li>
      ))}
    </ul>
  );
};
