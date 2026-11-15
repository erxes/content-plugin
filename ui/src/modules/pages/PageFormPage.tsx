import {
  type Icon,
  IconAlignLeft,
  IconFileText,
  IconHierarchy,
  IconLetterCase,
  IconLink,
  IconPhoto,
} from '@tabler/icons-react';
import { Button, Input, Spinner, Textarea } from 'erxes-ui';
import { ChoiceSelect } from '~/components/ChoiceSelect.tsx';
import { ContentPage, PageSection } from '~/components/ContentPage.tsx';
import { FormRow } from '~/components/FormRow.tsx';
import { EmptyState } from '~/components/States.tsx';
import { Translations } from '~/components/Translations.tsx';
import { useT } from '~/i18n/i18n.ts';
import { websitePath } from '~/lib/website.ts';
import { BlocksEditor } from './BlocksEditor.tsx';
import { NO_PARENT, usePageForm } from './usePageForm.ts';

type Form = ReturnType<typeof usePageForm>;

const PageFields = ({ form }: { form: Form }) => {
  const t = useT();
  const { draft, setDraft } = form;
  const text = (key: 'name' | 'slug' | 'coverImage', label: string, icon: Icon, hint?: string) => (
    <FormRow id={`page-${key}`} label={label} icon={icon} hint={hint} required={key === 'name'}>
      <Input
        id={`page-${key}`}
        required={key === 'name'}
        value={draft[key]}
        onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
      />
    </FormRow>
  );

  return (
    <>
      <PageSection title={t('Page')}>
        {text('name', 'Name', IconLetterCase)}
        {text('slug', 'Slug', IconLink, 'Left empty on a new page, it follows the name.')}
        <FormRow label="Parent" icon={IconHierarchy}>
          <ChoiceSelect
            label="Parent"
            value={draft.parentId ?? NO_PARENT}
            choices={form.parents}
            onChange={(parentId) =>
              setDraft({ ...draft, parentId: parentId === NO_PARENT ? null : parentId })
            }
          />
        </FormRow>
        {text('coverImage', 'Cover image URL', IconPhoto)}
        <FormRow id="page-description" label="Description" icon={IconAlignLeft}>
          <Textarea
            id="page-description"
            rows={2}
            value={draft.description}
            onChange={(event) => setDraft({ ...draft, description: event.target.value })}
          />
        </FormRow>
      </PageSection>
      {/* The body is long, so it spans the column under its heading rather than sitting in a row. */}
      <PageSection title={t('Content')}>
        <Textarea
          id="page-content"
          aria-label={t('Content')}
          rows={12}
          className="font-mono text-xs"
          value={draft.content}
          onChange={(event) => setDraft({ ...draft, content: event.target.value })}
        />
        <p className="text-xs text-muted-foreground">{t('HTML is kept as written.')}</p>
      </PageSection>
    </>
  );
};

/** `pages/detail` and `pages/detail/:pageId`: one form for a new page and an existing one. */
export const PageFormPage = () => {
  const t = useT();
  const form = usePageForm();
  const ready = !form.loading && !form.notFound;

  return (
    <ContentPage
      icon={IconFileText}
      crumbs={[
        { label: form.website?.name ?? 'Website', to: websitePath(form.websiteId, 'posts') },
        { label: 'Pages', to: websitePath(form.websiteId, 'pages') },
        { label: form.page?.name ?? (form.loading ? 'Page' : 'New page') },
      ]}
      actions={
        ready && (
          <Button type="submit" form="page-form" disabled={form.saving || !form.draft.name.trim()}>
            {form.saving && <Spinner size="sm" />}
            {t('Save')}
          </Button>
        )
      }
    >
      {form.loading && <Spinner className="m-6" />}
      {form.notFound && <EmptyState icon={IconFileText} title={t('This page was not found')} />}
      {ready && (
        <form id="page-form" action={form.save} className="mx-auto flex w-full max-w-3xl flex-col">
          <PageFields form={form} />
          <BlocksEditor
            blocks={form.draft.blocks}
            onChange={(blocks) => form.setDraft({ ...form.draft, blocks })}
          />
        </form>
      )}
      {ready && form.page && (form.website?.languages.length ?? 0) > 1 && (
        // Its own form, saved apart from the page's: the page's Save is for the page.
        <div className="mx-auto w-full max-w-3xl">
          <PageSection title={t('Translations')}>
            <Translations objectType="page" objectId={form.page.id} websiteId={form.websiteId} />
          </PageSection>
        </div>
      )}
    </ContentPage>
  );
};
