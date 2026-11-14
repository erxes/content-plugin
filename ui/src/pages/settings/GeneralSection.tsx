import { Input, Switch, Textarea } from 'erxes-ui';
import { useState } from 'react';
import { ChoiceSelect } from '../../components/ChoiceSelect.tsx';
import { PageSection } from '../../components/ContentPage.tsx';
import { Field } from '../../components/Field.tsx';
import { humanize } from '../../lib/format.ts';
import { useT } from '../../lib/i18n.ts';
import { POST_STATUSES } from '../../lib/posts.ts';
import type { Website } from '../../lib/types.ts';
import { SaveFooter } from './SaveFooter.tsx';
import { useSaveWebsite } from './useSaveWebsite.ts';

const STATUS_CHOICES = POST_STATUSES.map((value) => ({ value, label: humanize(value) }));
const URL_FIELDS = [
  { value: 'id' as const, label: 'Id' },
  { value: 'slug' as const, label: 'Slug' },
  { value: 'number' as const, label: 'Number' },
];

const pick = (website: Website) => ({
  name: website.name,
  description: website.description,
  domain: website.domain,
  publicUrl: website.publicUrl,
  metaTitle: website.metaTitle,
  metaDescription: website.metaDescription,
  defaultPostStatus: website.defaultPostStatus,
  allowComments: website.allowComments,
  postUrlField: website.postUrlField,
  postUrlPrefix: website.postUrlPrefix,
});

type Text = 'name' | 'description' | 'domain' | 'publicUrl' | 'metaTitle' | 'postUrlPrefix';

/** Name, addresses, SEO and how posts are published and addressed. */
export const GeneralSection = ({ website }: { website: Website }) => {
  const t = useT();
  const save = useSaveWebsite();
  const [draft, setDraft] = useState(() => pick(website));
  const text = (key: Text, label: string, description?: string) => (
    <Field id={`website-${key}`} label={label} description={description}>
      <Input
        id={`website-${key}`}
        value={draft[key]}
        onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
      />
    </Field>
  );

  return (
    <PageSection title={t('General')}>
      <form action={() => save.mutate({ id: website.id, ...draft })}>
        <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2">
          {text('name', 'Name')}
          {text('domain', 'Domain')}
          {text('publicUrl', 'Public URL', 'Where the site is read, for links to posts.')}
          {text('metaTitle', 'SEO title')}
          <Field id="website-description" label="Description" className="md:col-span-2">
            <Textarea
              id="website-description"
              rows={2}
              value={draft.description}
              onChange={(event) => setDraft({ ...draft, description: event.target.value })}
            />
          </Field>
          <Field id="website-meta-description" label="SEO description" className="md:col-span-2">
            <Textarea
              id="website-meta-description"
              rows={2}
              value={draft.metaDescription}
              onChange={(event) => setDraft({ ...draft, metaDescription: event.target.value })}
            />
          </Field>
          <Field label="Status of new posts" description="For editors who can approve.">
            <ChoiceSelect
              label="Status of new posts"
              value={draft.defaultPostStatus}
              choices={STATUS_CHOICES}
              onChange={(defaultPostStatus) => setDraft({ ...draft, defaultPostStatus })}
            />
          </Field>
          <Field label="Post addresses use">
            <ChoiceSelect
              label="Post addresses use"
              value={draft.postUrlField}
              choices={URL_FIELDS}
              onChange={(postUrlField) => setDraft({ ...draft, postUrlField })}
            />
          </Field>
          {text('postUrlPrefix', 'Post address prefix', 'Such as /posts or /news.')}
          <label className="flex items-center justify-between gap-3 self-end text-sm font-medium">
            {t('Allow comments')}
            <Switch
              checked={draft.allowComments}
              onCheckedChange={(allowComments) => setDraft({ ...draft, allowComments })}
            />
          </label>
        </div>
        <SaveFooter busy={save.isPending} />
      </form>
    </PageSection>
  );
};
