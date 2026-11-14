import { IconSettings, IconTrash } from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Spinner, useConfirm } from 'erxes-ui';
import { useNavigate } from 'react-router-dom';
import { ContentPage, PageSection } from '../../components/ContentPage.tsx';
import { useErrorToast } from '../../lib/errors.ts';
import { useT } from '../../lib/i18n.ts';
import type { Website } from '../../lib/types.ts';
import { useWebsite, websitePath } from '../../lib/website.ts';
import { orpc } from '../../orpc.ts';
import { AccessSection } from './AccessSection.tsx';
import { ApiKeySection } from './ApiKeySection.tsx';
import { GeneralSection } from './GeneralSection.tsx';
import { LanguagesSection } from './LanguagesSection.tsx';

const DeleteSection = ({ website }: { website: Website }) => {
  const t = useT();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { confirm } = useConfirm();
  const remove = useMutation(
    orpc.websites.remove.mutationOptions({
      onError: useErrorToast(),
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: orpc.websites.key() });
        void navigate('/content/cms');
      },
    }),
  );

  return (
    <PageSection
      title={t('Delete website')}
      actions={
        <Button
          variant="destructive"
          disabled={remove.isPending}
          onClick={() =>
            void confirm({
              message: t('Delete “{{name}}”?', { name: website.name }),
              options: {
                description: t(
                  'Its posts, pages, menus and API key go too. This cannot be undone.',
                ),
                okLabel: t('Delete'),
                variants: { ok: 'destructive' },
              },
            }).then(() => remove.mutate({ id: website.id }))
          }
        >
          <IconTrash />
          {t('Delete')}
        </Button>
      }
    />
  );
};

/** `cms/:websiteId/settings`: everything about the website besides its content. */
export const SettingsPage = () => {
  const { websiteId, website } = useWebsite();

  return (
    <ContentPage
      icon={IconSettings}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Settings' },
      ]}
      className="p-4"
    >
      {website ? (
        <div key={website.updatedAt.toString()} className="flex max-w-4xl flex-col gap-4">
          <GeneralSection website={website} />
          <LanguagesSection website={website} />
          <AccessSection website={website} />
          <ApiKeySection websiteId={websiteId} />
          <DeleteSection website={website} />
        </div>
      ) : (
        <Spinner className="m-6" />
      )}
    </ContentPage>
  );
};
