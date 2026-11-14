import { IconLanguage, IconPencil, IconTags, IconTrash } from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Spinner } from 'erxes-ui';
import { PageSection } from '../../components/ContentPage.tsx';
import { type RowAction, RowMenu } from '../../components/RowMenu.tsx';
import { EmptyState } from '../../components/States.tsx';
import { useAccess } from '../../lib/access.tsx';
import { useT } from '../../lib/i18n.ts';
import { useCrud } from '../../lib/useCrud.ts';
import { orpc } from '../../orpc.ts';
import type { Tag } from './TagDialog.tsx';

/** The website's tags matching `search`, each with edit, translate and delete. */
export const TagList = ({
  websiteId,
  search,
  translatable,
  onEdit,
  onTranslate,
}: {
  websiteId: string;
  search: string;
  translatable: boolean;
  onEdit: (tag: Tag) => void;
  onTranslate: (tag: Tag) => void;
}) => {
  const t = useT();
  const { can } = useAccess();
  const crud = useCrud(orpc.tags.key());
  const remove = useMutation(orpc.tags.remove.mutationOptions(crud));
  const { data, isPending } = useQuery(
    orpc.tags.list.queryOptions({
      input: { websiteId, perPage: 1000, ...(search ? { search } : {}) },
    }),
  );
  const tags = data?.tags ?? [];
  const actions = (tag: Tag): RowAction[] => [
    { label: 'Edit', icon: IconPencil, onClick: () => onEdit(tag) },
    ...(translatable
      ? [{ label: 'Translations', icon: IconLanguage, onClick: () => onTranslate(tag) }]
      : []),
    {
      label: 'Delete',
      icon: IconTrash,
      destructive: true,
      onClick: () =>
        void crud
          .confirmDelete(tag.name, 'Posts lose this tag.')
          .then(() => remove.mutate({ id: tag.id })),
    },
  ];

  return (
    <PageSection className="max-w-3xl">
      {isPending && <Spinner className="m-6" />}
      {!isPending && !tags.length && <EmptyState icon={IconTags} title={t('No tags yet')} />}
      <ul className="divide-y text-sm">
        {tags.map((tag) => (
          <li key={tag.id} className="flex items-center gap-3 px-3 py-2">
            {can('website.manage') && <RowMenu name={tag.name} actions={actions(tag)} />}
            <span
              className="size-3 shrink-0 rounded-full border"
              style={{ background: tag.colorCode || undefined }}
            />
            <span className="flex-1 font-medium">{tag.name}</span>
            <span className="font-mono text-xs text-muted-foreground">{tag.slug}</span>
          </li>
        ))}
      </ul>
    </PageSection>
  );
};
