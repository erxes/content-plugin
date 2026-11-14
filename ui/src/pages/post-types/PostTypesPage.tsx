import { IconLayoutList, IconPencil, IconPlus, IconTrash } from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button, Spinner } from 'erxes-ui';
import { useState } from 'react';
import { ContentPage, PageSection } from '../../components/ContentPage.tsx';
import { RowMenu } from '../../components/RowMenu.tsx';
import { EmptyState } from '../../components/States.tsx';
import { StatusBadge } from '../../components/StatusBadge.tsx';
import { useT } from '../../lib/i18n.ts';
import { useCrud } from '../../lib/useCrud.ts';
import { useWebsite, websitePath } from '../../lib/website.ts';
import { orpc } from '../../orpc.ts';
import { type PostType, PostTypeDialog } from './PostTypeDialog.tsx';

/** `cms/:websiteId/custom-types`: kinds of posts beyond the plain post, such as events. */
export const PostTypesPage = () => {
  const t = useT();
  const { websiteId, website } = useWebsite();
  const [open, setOpen] = useState<{ type?: PostType }>();
  const crud = useCrud(orpc.postTypes.key());
  const remove = useMutation(orpc.postTypes.remove.mutationOptions(crud));
  const { data: types = [], isPending } = useQuery(
    orpc.postTypes.list.queryOptions({ input: { websiteId } }),
  );

  return (
    <ContentPage
      icon={IconLayoutList}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Post types' },
      ]}
      className="p-4"
      actions={
        <Button onClick={() => setOpen({})}>
          <IconPlus />
          {t('New post type')}
        </Button>
      }
    >
      <PageSection className="max-w-3xl">
        {isPending && <Spinner className="m-6" />}
        {!isPending && !types.length && (
          <EmptyState
            icon={IconLayoutList}
            title={t('No post types yet')}
            description={t('Add one for posts that are not articles, such as events or jobs.')}
          />
        )}
        <ul className="divide-y text-sm">
          {types.map((type) => (
            <li key={type.id} className="flex items-center gap-3 px-3 py-2">
              <RowMenu
                name={type.label}
                actions={[
                  { label: 'Edit', icon: IconPencil, onClick: () => setOpen({ type }) },
                  {
                    label: 'Delete',
                    icon: IconTrash,
                    destructive: true,
                    onClick: () =>
                      void crud
                        .confirmDelete(type.label)
                        .then(() => remove.mutate({ id: type.id })),
                  },
                ]}
              />
              <span className="flex-1 font-medium">{type.pluralLabel}</span>
              <span className="font-mono text-xs text-muted-foreground">{type.code}</span>
              <StatusBadge status={type.isActive ? 'active' : 'inactive'} />
            </li>
          ))}
        </ul>
      </PageSection>
      {open && (
        <PostTypeDialog websiteId={websiteId} type={open.type} onClose={() => setOpen(undefined)} />
      )}
    </ContentPage>
  );
};
