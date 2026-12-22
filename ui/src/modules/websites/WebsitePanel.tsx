import {
  IconBuildingStore,
  IconCalendar,
  IconLanguage,
  IconLetterCase,
  IconLock,
  IconNews,
  IconSettings,
  IconUser,
  IconWorld,
  IconWorldWww,
} from '@tabler/icons-react';
import { memberQueries } from '@erxes/core-contract/client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Badge,
  Input,
  MemberLink,
  type TRecordDraftProps,
  type TRecordSlotProps,
  useFormat,
  useToast,
} from 'erxes-ui';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChoiceSelect } from '~/components/ChoiceSelect.tsx';
import { FormRow } from '~/components/FormRow.tsx';
import { MoreMenu, type RowAction } from '~/components/list/RowMenu.tsx';
import { Field, Loaded, PanelTitle, Section } from '~/components/Panel.tsx';
import { RecordForm } from '~/components/RecordForm.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useAccess } from '~/lib/access.tsx';
import { useErrorToast } from '~/lib/errors.ts';
import { savingOf } from '~/lib/useCrud.ts';
import { humanize, LANGUAGE_NAMES, languageName, textOf } from '~/lib/format.ts';
import type { Website } from '~/lib/types.ts';
import { websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { KIND_CHOICES } from '@/settings/GeneralSection.tsx';
import { WEBSITE_KINDS } from '@/settings/websiteSettings.ts';
import { NEW_PORTAL, PortalChoiceField, portalChoiceOf } from './PortalChoiceField.tsx';

const LANGUAGE_CHOICES = Object.entries(LANGUAGE_NAMES).map(([value, label]) => ({
  value,
  label,
}));

/** A new website's type: a company's, or a newsroom with its review step and full reports. */
const KindField = () => {
  const [kind, setKind] = useState<(typeof WEBSITE_KINDS)[number]>('site');

  return (
    <FormRow
      label="Website type"
      icon={IconBuildingStore}
      hint="A news website adds the review step, banners, the watermark, the dateline and the full reports."
    >
      <input type="hidden" name="kind" value={kind} />
      <ChoiceSelect
        label="Website type"
        value={kind}
        choices={KIND_CHOICES.flatMap((choice) => {
          const value = WEBSITE_KINDS.find((item) => item === choice.value);

          return value ? [{ value, label: choice.label }] : [];
        })}
        onChange={setKind}
      />
    </FormRow>
  );
};

/** The website the panel shows; its slots share this one query. */
const useWebsiteRecord = (id: string) =>
  useQuery(orpc.websites.get.queryOptions({ input: { id } }));

/** The default language pick, sent with the form as `language`. */
const LanguageField = () => {
  const [language, setLanguage] = useState('mn');

  return (
    <FormRow label="Default language" icon={IconLanguage}>
      <input type="hidden" name="language" value={language} />
      <ChoiceSelect
        label="Default language"
        value={language}
        choices={LANGUAGE_CHOICES}
        onChange={setLanguage}
      />
    </FormRow>
  );
};

/**
 * A new website in core's side panel, with the portal its customers sign in to: Save puts it in
 * the draft's place and opens its posts.
 */
export const WebsiteNew = ({ onCreated, onCancel }: TRecordDraftProps) => {
  const t = useT();
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const showError = useErrorToast();
  const [name, setName] = useState('');
  const [portal, setPortal] = useState(NEW_PORTAL);

  const create = useMutation(
    orpc.websites.create.mutationOptions({
      onError: showError,
      // Opened first, as every panel form does (`saveOptions`), then the lists refresh.
      onSuccess: (website, input) => {
        toast({ title: t('Saved') });

        // Core failed to join the portal: the website is made, and picks one in its settings.
        if (input.portal && !website.portalId) {
          toast({
            title: t('The website has no portal yet: pick one in its Website API settings'),
            variant: 'destructive',
          });
        }

        onCreated(website.id);
        void navigate(websitePath(website.id, 'posts'));

        return queryClient.invalidateQueries({ queryKey: orpc.websites.key() });
      },
    }),
  );

  const save = (form: FormData) => {
    const language = textOf(form.get('language'));
    const { choice, problem } = portalChoiceOf(portal, name);

    if (problem) {
      showError(new Error(problem));

      return;
    }

    create.mutate({
      name,
      kind: WEBSITE_KINDS.find((kind) => kind === textOf(form.get('kind'))) ?? 'site',
      domain: textOf(form.get('domain')),
      language,
      languages: [language],
      portal: choice,
    });
  };

  return (
    <RecordForm
      busy={savingOf(create)}
      saveLabel="Create website"
      onSubmit={save}
      onCancel={onCancel}
    >
      <FormRow id="website-name" label="Name" icon={IconLetterCase} required>
        <Input
          id="website-name"
          name="name"
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </FormRow>
      <FormRow id="website-domain" label="Domain" icon={IconWorld} hint="For example example.com">
        <Input id="website-domain" name="domain" />
      </FormRow>
      <KindField />
      <LanguageField />
      <PortalChoiceField
        value={portal}
        onChange={setPortal}
        defaultName={name}
        allowNone
        idPrefix="website"
        Row={FormRow}
      />
    </RecordForm>
  );
};

export const WebsiteTitle = ({ contentId }: TRecordSlotProps) => (
  <PanelTitle query={useWebsiteRecord(contentId)} title={(website) => website.name} />
);

/** Its posts, and its settings for members who manage websites. */
export const useWebsiteActions = () => {
  const navigate = useNavigate();
  const { can } = useAccess();

  return (website: Pick<Website, 'id'>): RowAction[] => [
    {
      label: 'Posts',
      icon: IconNews,
      onClick: () => void navigate(websitePath(website.id, 'posts')),
    },
    ...(can('website.manage')
      ? [
          {
            label: 'Settings',
            icon: IconSettings,
            onClick: () => void navigate(websitePath(website.id, 'settings')),
          },
        ]
      : []),
  ];
};

export const WebsiteActions = ({ contentId }: TRecordSlotProps) => {
  const website = useWebsiteRecord(contentId).data;
  const actions = useWebsiteActions();

  return website ? <MoreMenu ghost actions={actions(website)} /> : null;
};

const WebsiteFields = ({ website }: { website: Website }) => {
  const t = useT();
  const format = useFormat();

  return (
    <Section title="Website">
      <Field label="Name" icon={IconLetterCase}>
        {website.name}
      </Field>
      <Field label="Domain" icon={IconWorldWww}>
        {website.domain || t('No domain')}
      </Field>
      <Field label="Languages" icon={IconLanguage}>
        <span className="flex flex-wrap gap-1">
          {website.languages.map((code) => (
            <Badge key={code} variant={code === website.language ? 'info' : 'secondary'}>
              {t(languageName(code))}
            </Badge>
          ))}
        </span>
      </Field>
      <Field label="Access" icon={IconLock}>
        {t(humanize(website.accessPolicy))}
      </Field>
      <Field label="Created by" icon={IconUser}>
        <MemberLink memberId={website.createdBy} members={memberQueries} />
      </Field>
      <Field label="Created" icon={IconCalendar}>
        {format.dateTime(website.createdAt)}
      </Field>
    </Section>
  );
};

/** The Detail tab: what the website is; its Settings page changes it. */
export const WebsiteDetail = ({ contentId }: TRecordSlotProps) => (
  <Loaded query={useWebsiteRecord(contentId)}>
    {(website) => <WebsiteFields website={website} />}
  </Loaded>
);
