import {
  type Icon,
  IconAlignLeft,
  IconCircleDashed,
  IconLetterCase,
  IconLink,
  IconMessageCircle,
  IconRoute,
  IconSearch,
  IconTextCaption,
  IconWorld,
  IconWorldWww,
} from '@tabler/icons-react';
import { Input, Switch, Textarea } from 'erxes-ui';
import { ChoiceSelect } from '~/components/ChoiceSelect.tsx';
import { PageSection } from '~/components/ContentPage.tsx';
import { FormRow } from '~/components/FormSheet.tsx';
import { humanize } from '~/lib/format.ts';
import { useT } from '~/i18n/i18n.ts';
import { POST_STATUSES } from '~/lib/posts.ts';
import type { SettingsForm } from './useSettingsDraft.ts';

const STATUS_CHOICES = POST_STATUSES.map((value) => ({ value, label: humanize(value) }));
const URL_FIELDS = [
  { value: 'id' as const, label: 'Id' },
  { value: 'slug' as const, label: 'Slug' },
  { value: 'number' as const, label: 'Number' },
];

type Text = 'name' | 'domain' | 'publicUrl' | 'metaTitle' | 'postUrlPrefix';

const TextRow = ({
  form,
  field,
  label,
  icon,
  hint,
}: {
  form: SettingsForm;
  field: Text;
  label: string;
  icon: Icon;
  hint?: string;
}) => (
  <FormRow id={`website-${field}`} label={label} icon={icon} hint={hint}>
    <Input
      id={`website-${field}`}
      value={form.draft[field]}
      onChange={(event) => form.set({ [field]: event.target.value })}
    />
  </FormRow>
);

/** Name, addresses and what search engines show. */
export const GeneralSection = ({ form }: { form: SettingsForm }) => {
  const t = useT();
  const { draft, set } = form;

  return (
    <>
      <PageSection title={t('General')}>
        <TextRow form={form} field="name" label="Name" icon={IconLetterCase} />
        <TextRow form={form} field="domain" label="Domain" icon={IconWorldWww} />
        <TextRow
          form={form}
          field="publicUrl"
          label="Public URL"
          icon={IconWorld}
          hint="Where the site is read, for links to posts."
        />
        <FormRow id="website-description" label="Description" icon={IconAlignLeft}>
          <Textarea
            id="website-description"
            rows={2}
            value={draft.description}
            onChange={(event) => set({ description: event.target.value })}
          />
        </FormRow>
      </PageSection>
      <PageSection title={t('Search engines')}>
        <TextRow form={form} field="metaTitle" label="SEO title" icon={IconSearch} />
        <FormRow id="website-meta-description" label="SEO description" icon={IconTextCaption}>
          <Textarea
            id="website-meta-description"
            rows={2}
            value={draft.metaDescription}
            onChange={(event) => set({ metaDescription: event.target.value })}
          />
        </FormRow>
      </PageSection>
    </>
  );
};

/** How posts are published and addressed. */
export const PostsSection = ({ form }: { form: SettingsForm }) => {
  const t = useT();
  const { draft, set } = form;

  return (
    <PageSection title={t('Posts')}>
      <FormRow
        label="Status of new posts"
        icon={IconCircleDashed}
        hint="For editors who can approve."
      >
        <ChoiceSelect
          label="Status of new posts"
          value={draft.defaultPostStatus}
          choices={STATUS_CHOICES}
          onChange={(defaultPostStatus) => set({ defaultPostStatus })}
        />
      </FormRow>
      <FormRow label="Post addresses use" icon={IconLink}>
        <ChoiceSelect
          label="Post addresses use"
          value={draft.postUrlField}
          choices={URL_FIELDS}
          onChange={(postUrlField) => set({ postUrlField })}
        />
      </FormRow>
      <TextRow
        form={form}
        field="postUrlPrefix"
        label="Post address prefix"
        icon={IconRoute}
        hint="Such as /posts or /news."
      />
      <FormRow id="website-comments" label="Allow comments" icon={IconMessageCircle}>
        <Switch
          id="website-comments"
          checked={draft.allowComments}
          onCheckedChange={(allowComments) => set({ allowComments })}
        />
      </FormRow>
    </PageSection>
  );
};
