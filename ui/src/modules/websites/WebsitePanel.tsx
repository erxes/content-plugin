import {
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

const LANGUAGE_CHOICES = Object.entries(LANGUAGE_NAMES).map(([value, label]) => ({
  value,
  label,
}));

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

/** A new website in core's side panel: Save puts it in the draft's place and opens its posts. */
export const WebsiteNew = ({ onCreated, onCancel }: TRecordDraftProps) => {
  const t = useT();
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const create = useMutation(
    orpc.websites.create.mutationOptions({
      onError: useErrorToast(),
      // Opened first, as every panel form does (`saveOptions`), then the lists refresh.
      onSuccess: (website) => {
        toast({ title: t('Saved') });
        onCreated(website.id);
        void navigate(websitePath(website.id, 'posts'));

        return queryClient.invalidateQueries({ queryKey: orpc.websites.key() });
      },
    }),
  );

  const save = (form: FormData) => {
    const language = textOf(form.get('language'));

    create.mutate({
      name: textOf(form.get('name')),
      domain: textOf(form.get('domain')),
      language,
      languages: [language],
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
        <Input id="website-name" name="name" required />
      </FormRow>
      <FormRow id="website-domain" label="Domain" icon={IconWorld} hint="For example example.com">
        <Input id="website-domain" name="domain" />
      </FormRow>
      <LanguageField />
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
