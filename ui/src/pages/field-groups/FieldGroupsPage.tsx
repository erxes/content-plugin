import { IconForms, IconPencil, IconPlus, IconTrash } from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Badge, Button, Spinner } from 'erxes-ui';
import { useState } from 'react';
import { ContentPage, PageSection } from '../../components/ContentPage.tsx';
import { RowMenu } from '../../components/RowMenu.tsx';
import { EmptyState } from '../../components/States.tsx';
import type { FieldGroup } from '../../lib/fieldGroups.ts';
import { useT } from '../../lib/i18n.ts';
import { useCrud } from '../../lib/useCrud.ts';
import { useWebsite, websitePath } from '../../lib/website.ts';
import { orpc } from '../../orpc.ts';
import { FieldGroupDialog } from './FieldGroupDialog.tsx';

/** `cms/:websiteId/custom-fields`: extra fields posts, pages and categories carry. */
export const FieldGroupsPage = () => {
  const t = useT();
  const { websiteId, website } = useWebsite();
  const [open, setOpen] = useState<{ group?: FieldGroup }>();
  const crud = useCrud(orpc.fieldGroups.key());
  const remove = useMutation(orpc.fieldGroups.remove.mutationOptions(crud));
  const { data: groups = [], isPending } = useQuery(
    orpc.fieldGroups.list.queryOptions({ input: { websiteId } }),
  );

  return (
    <ContentPage
      icon={IconForms}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Custom fields' },
      ]}
      className="p-4"
      actions={
        <Button onClick={() => setOpen({})}>
          <IconPlus />
          {t('New group')}
        </Button>
      }
    >
      <PageSection className="max-w-3xl">
        {isPending && <Spinner className="m-6" />}
        {!isPending && !groups.length && (
          <EmptyState
            icon={IconForms}
            title={t('No custom fields yet')}
            description={t('Add fields such as a venue or a price that posts fill in.')}
          />
        )}
        <ul className="divide-y text-sm">
          {groups.map((group) => (
            <li key={group.id} className="flex items-center gap-3 px-3 py-2">
              <RowMenu
                name={group.label}
                actions={[
                  { label: 'Edit', icon: IconPencil, onClick: () => setOpen({ group }) },
                  {
                    label: 'Delete',
                    icon: IconTrash,
                    destructive: true,
                    onClick: () =>
                      void crud
                        .confirmDelete(group.label, 'Values saved in these fields go too.')
                        .then(() => remove.mutate({ id: group.id })),
                  },
                ]}
              />
              <span className="flex-1 font-medium">{group.label}</span>
              <span className="font-mono text-xs text-muted-foreground">{group.code}</span>
              <Badge variant="secondary">
                {t('Fields: {{total}}', { total: group.fields.length })}
              </Badge>
            </li>
          ))}
        </ul>
      </PageSection>
      {open && (
        <FieldGroupDialog
          websiteId={websiteId}
          group={open.group}
          onClose={() => setOpen(undefined)}
        />
      )}
    </ContentPage>
  );
};
