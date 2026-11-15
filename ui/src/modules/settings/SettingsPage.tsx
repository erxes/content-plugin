import { IconSettings, IconTrash } from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Spinner, useConfirm } from 'erxes-ui';
import { useNavigate } from 'react-router-dom';
import { ContentPage } from '~/components/ContentPage.tsx';
import { MoreMenu } from '~/components/list/RowMenu.tsx';
import { useErrorToast } from '~/lib/errors.ts';
import { useT } from '~/i18n/i18n.ts';
import type { Website } from '~/lib/types.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { AccessSection } from './AccessSection.tsx';
import { ApiKeySection } from './ApiKeySection.tsx';
import { GeneralSection, PostsSection } from './GeneralSection.tsx';
import { LanguagesSection } from './LanguagesSection.tsx';
import { type SettingsForm, useSettingsDraft } from './useSettingsDraft.ts';

/** Deleting the website, after a confirmation, behind the header's More. */
const useDeleteWebsite = (website: Website) => {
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

  return () =>
    void confirm({
      message: t('Delete “{{name}}”?', { name: website.name }),
      options: {
        description: t('Its posts, pages, menus and API key go too. This cannot be undone.'),
        okLabel: t('Delete'),
        variants: { ok: 'destructive' },
      },
    }).then(() => remove.mutate({ id: website.id }));
};

const Actions = ({ website, form }: { website: Website; form: SettingsForm }) => {
  const t = useT();
  const remove = useDeleteWebsite(website);

  return (
    <>
      <MoreMenu
        actions={[{ label: 'Delete website', icon: IconTrash, destructive: true, onClick: remove }]}
      />
      <Button disabled={!form.changed || form.saving} onClick={form.save}>
        {form.saving && <Spinner size="sm" />}
        {t('Save')}
      </Button>
    </>
  );
};

/** The settings, as rows in flat sections, saved together; the API key saves on its own. */
const SettingsBody = ({ website }: { website: Website }) => {
  const form = useSettingsDraft(website);

  return (
    <ContentPage
      icon={IconSettings}
      crumbs={[
        { label: website.name, to: websitePath(website.id, 'posts') },
        { label: 'Settings' },
      ]}
      actions={<Actions website={website} form={form} />}
    >
      <div className="mx-auto flex w-full max-w-3xl flex-col">
        <GeneralSection form={form} />
        <PostsSection form={form} />
        <LanguagesSection form={form} />
        <AccessSection form={form} />
        <ApiKeySection websiteId={website.id} />
      </div>
    </ContentPage>
  );
};

/** `cms/:websiteId/settings`: everything about the website besides its content. */
export const SettingsPage = () => {
  const { website } = useWebsite();

  if (!website) return <Spinner className="m-6" />;

  return <SettingsBody key={website.updatedAt.toString()} website={website} />;
};
