import { IconSettings, IconTrash } from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Spinner, useConfirm } from 'erxes-ui';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageForm, FormPage as Page, FormCard } from '~/components/FormPage.tsx';
import { useSaveForm } from '~/lib/useSaveForm.ts';
import { useT } from '~/i18n/i18n.ts';
import { WEBSITE_TYPE } from '~/lib/records.ts';
import type { Website } from '~/lib/types.ts';
import { useRemoveOptions } from '~/lib/useCrud.ts';
import { useNewsroom, useWebsite, websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { AccessSection } from './AccessSection.tsx';
import { BannersSection } from './BannersSection.tsx';
import { CategoryAccessSection } from './CategoryAccessSection.tsx';
import {
  AppearanceSection,
  GeneralSection,
  PostsSection,
  SearchEnginesSection,
} from './GeneralSection.tsx';
import { LanguagesSection } from './LanguagesSection.tsx';
import { MediaSection } from './MediaSection.tsx';
import { MembersSection } from './MembersSection.tsx';
import { PostTypeAccessSection } from './PostTypeAccessSection.tsx';
import { NewRoleButton, RolesSection } from './RolesSection.tsx';
import { WatermarkSection } from './WatermarkSection.tsx';
import { WebsiteApiSection } from './WebsiteApiSection.tsx';
import { settingsOf, WebsiteSettings } from './websiteSettings.ts';

/** One settings page's form, over every setting, saved by the bar at the bottom. */
const SettingsForm = ({ website, children }: { website: Website; children: ReactNode }) => {
  const queryClient = useQueryClient();

  const update = useMutation(
    orpc.websites.update.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.websites.key() }),
    }),
  );

  // The form holds every setting, so a page saves its own and sends the rest as they were.
  const { form, saving, onSubmit } = useSaveForm({
    schema: WebsiteSettings,
    defaults: settingsOf(website),
    save: (values) => update.mutateAsync({ id: website.id, ...values }),
  });

  return (
    <PageForm form={form} onSubmit={onSubmit} saving={saving}>
      {children}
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
        description: t('Its posts, pages and menus go too. This cannot be undone.'),
        okLabel: t('Delete'),
        variants: { ok: 'destructive' },
      },
    }).then(() => remove.mutate({ id: website.id }));

  return (
    <FormCard
      title="Delete website"
      description="Its posts, pages and menus go too. This cannot be undone."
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

/**
 * A settings page: the breadcrumb to it under the website's settings, then its cards, in the
 * same column on every page.
 */
const SettingsFrame = ({
  name,
  width,
  actions,
  children,
}: {
  /** English source text, as the settings sidebar names the page. */
  name: string;
  /** The page's one primary action, such as New role. */
  actions?: ReactNode;
  /** `wide` for a page whose table needs the room, as Roles' column per role. */
  width?: 'wide';
  children: (website: Website) => ReactNode;
}) => {
  const { website } = useWebsite();

  if (!website) return <Spinner className="m-6" />;

  const site = { label: website.name, to: websitePath(website.id, 'posts') };

  return (
    <Page
      icon={IconSettings}
      width={width}
      actions={actions}
      crumbs={[
        site,
        { label: 'Settings', to: websitePath(website.id, 'settings') },
        { label: name },
      ]}
    >
      {children(website)}
    </Page>
  );
};

/**
 * A settings page of one form. Saved settings come back with a new `updatedAt`, and the form
 * starts again from them.
 */
/** A part of a page only a news website has. */
const NewsroomOnly = ({ children }: { children: ReactNode }) => (useNewsroom() ? children : null);

const FormSettings = ({
  name,
  children,
}: {
  /** English source text, as the settings sidebar names the page. */
  name: string;
  /** The page's cards; `website` for the ones that read it. */
  children: (website: Website) => ReactNode;
}) => (
  <SettingsFrame name={name}>
    {(website) => (
      <SettingsForm key={website.updatedAt.toString()} website={website}>
        {children(website)}
      </SettingsForm>
    )}
  </SettingsFrame>
);

/** `settings/details`: the website's name, addresses, logo and icon, and deleting it. */
export const DetailsSettingsPage = () => (
  <SettingsFrame name="Website details">
    {(website) => (
      <>
        <SettingsForm key={website.updatedAt.toString()} website={website}>
          <GeneralSection />
          <AppearanceSection />
        </SettingsForm>
        <DeleteWebsiteSection website={website} />
      </>
    )}
  </SettingsFrame>
);

export const SearchSettingsPage = () => (
  <FormSettings name="SEO & sharing">{() => <SearchEnginesSection />}</FormSettings>
);

export const PostsSettingsPage = () => (
  <FormSettings name="Posts">
    {() => (
      <>
        <PostsSection />
        <NewsroomOnly>
          <WatermarkSection />
        </NewsroomOnly>
      </>
    )}
  </FormSettings>
);

export const LanguagesSettingsPage = () => (
  <FormSettings name="Languages">{() => <LanguagesSection />}</FormSettings>
);

/**
 * `settings/members`: who opens the website, saved with the form; each member's role and
 * languages, and their post types and categories here, save at once.
 */
export const MembersSettingsPage = () => (
  <SettingsFrame name="Members">
    {(website) => (
      <>
        <SettingsForm key={website.updatedAt.toString()} website={website}>
          <AccessSection />
        </SettingsForm>
        <MembersSection website={website} />
        <PostTypeAccessSection websiteId={website.id} />
        <CategoryAccessSection websiteId={website.id} />
      </>
    )}
  </SettingsFrame>
);

/** `settings/roles`: what each content role may do, on every website; each change saves at once. */
export const RolesSettingsPage = () => (
  <SettingsFrame name="Roles" width="wide" actions={<NewRoleButton />}>
    {() => <RolesSection />}
  </SettingsFrame>
);

/** `settings/media`: the media library on or off; it saves at once. */
export const MediaSettingsPage = () => (
  <SettingsFrame name="Media">{(website) => <MediaSection website={website} />}</SettingsFrame>
);

/** `settings/banners`: banners on or off, and their placements; each change saves at once. */
export const BannersSettingsPage = () => (
  <SettingsFrame name="Banners">{(website) => <BannersSection website={website} />}</SettingsFrame>
);

/** `settings/api`: the website API and the website's portal; each change saves at once. */
export const WebsiteApiSettingsPage = () => (
  <SettingsFrame name="Website API">
    {(website) => <WebsiteApiSection website={website} />}
  </SettingsFrame>
);
