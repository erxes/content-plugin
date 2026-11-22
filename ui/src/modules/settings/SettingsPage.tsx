import { IconSettings, IconTrash } from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Spinner, useConfirm } from 'erxes-ui';
import { useNavigate } from 'react-router-dom';
import { PageForm, FormPage as Page, FormCard } from '~/components/FormPage.tsx';
import { useSaveForm } from '~/lib/useSaveForm.ts';
import { useT } from '~/i18n/i18n.ts';
import { WEBSITE_TYPE } from '~/lib/records.ts';
import type { Website } from '~/lib/types.ts';
import { useRemoveOptions } from '~/lib/useCrud.ts';
import { useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { AccessSection } from './AccessSection.tsx';
import { ApiKeySection } from './ApiKeySection.tsx';
import { GeneralSection, PostsSection, SearchEnginesSection } from './GeneralSection.tsx';
import { LanguagesSection } from './LanguagesSection.tsx';
import { SignInSection } from './SignInSection.tsx';
import { settingsOf, WebsiteSettings } from './websiteSettings.ts';

/** The website's settings in one form, saved by the bar at the bottom. */
const WebsiteSettingsForm = ({ website }: { website: Website }) => {
  const queryClient = useQueryClient();

  const update = useMutation(
    orpc.websites.update.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.websites.key() }),
    }),
  );

  const { form, saving, onSubmit } = useSaveForm({
    schema: WebsiteSettings,
    defaults: settingsOf(website),
    save: (values) => update.mutateAsync({ id: website.id, ...values }),
  });

  return (
    <PageForm form={form} onSubmit={onSubmit} saving={saving}>
      <GeneralSection />
      <SearchEnginesSection />
      <PostsSection />
      <LanguagesSection />
      <AccessSection />
      <SignInSection website={website} />
    </PageForm>
  );
};

/** Deleting the website, after a confirmation: its own card, apart from Save. */
const DeleteWebsiteSection = ({ website }: { website: Website }) => {
  const t = useT();
  const navigate = useNavigate();
  const { confirm } = useConfirm();

  const removed = useRemoveOptions(orpc.websites.key(), WEBSITE_TYPE);

  const remove = useMutation(
    orpc.websites.remove.mutationOptions({
      ...removed,
      onSuccess: async (output, input) => {
        await removed.onSuccess(output, input);
        void navigate('/content/cms');
      },
    }),
  );

  const ask = () =>
    void confirm({
      message: t('Delete “{{name}}”?', { name: website.name }),
      options: {
        description: t('Its posts, pages, menus and API key go too. This cannot be undone.'),
        okLabel: t('Delete'),
        variants: { ok: 'destructive' },
      },
    }).then(() => remove.mutate({ id: website.id }));

  return (
    <FormCard
      title="Delete website"
      description="Its posts, pages, menus and API key go too. This cannot be undone."
      actions={
        <Button
          type="button"
          variant="destructive"
          size="sm"
          disabled={remove.isPending}
          onClick={ask}
        >
          {remove.isPending ? <Spinner size="sm" /> : <IconTrash />}
          {t('Delete website')}
        </Button>
      }
    />
  );
};

/** `cms/:websiteId/settings`: everything about the website besides its content. */
export const SettingsPage = () => {
  const { website } = useWebsite();

  if (!website) return <Spinner className="m-6" />;

  return (
    <Page
      icon={IconSettings}
      crumbs={[
        { label: website.name, to: websitePath(website.id, 'posts') },
        { label: 'Settings' },
      ]}
    >
      {/* Saved settings come back with a new `updatedAt`, and the form starts from them. */}
      <WebsiteSettingsForm key={website.updatedAt.toString()} website={website} />
      <ApiKeySection websiteId={website.id} />
      <DeleteWebsiteSection website={website} />
    </Page>
  );
};
