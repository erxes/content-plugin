import { IconDeviceFloppy, IconFileText } from '@tabler/icons-react';
import { Button, Input, Spinner, Textarea } from 'erxes-ui';
import { ChoiceSelect } from '../../components/ChoiceSelect.tsx';
import { ContentPage, PageSection } from '../../components/ContentPage.tsx';
import { Field } from '../../components/Field.tsx';
import { EmptyState } from '../../components/States.tsx';
import { useT } from '../../lib/i18n.ts';
import { websitePath } from '../../lib/website.ts';
import { BlocksEditor } from './BlocksEditor.tsx';
import { NO_PARENT, usePageForm } from './usePageForm.ts';

type Form = ReturnType<typeof usePageForm>;

const PageFields = ({ form }: { form: Form }) => {
  const { draft, setDraft } = form;
  const text = (key: 'name' | 'slug' | 'coverImage', label: string, description?: string) => (
    <Field id={`page-${key}`} label={label} description={description}>
      <Input
        id={`page-${key}`}
        required={key === 'name'}
        value={draft[key]}
        onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
      />
    </Field>
  );

  return (
    <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2">
      {text('name', 'Name')}
      {text('slug', 'Slug', 'Left empty on a new page, it follows the name.')}
      <Field label="Parent">
        <ChoiceSelect
          label="Parent"
          value={draft.parentId ?? NO_PARENT}
          choices={form.parents}
          onChange={(parentId) =>
            setDraft({ ...draft, parentId: parentId === NO_PARENT ? null : parentId })
          }
        />
      </Field>
      {text('coverImage', 'Cover image URL')}
      <Field id="page-description" label="Description" className="md:col-span-2">
        <Textarea
          id="page-description"
          rows={2}
          value={draft.description}
          onChange={(event) => setDraft({ ...draft, description: event.target.value })}
        />
      </Field>
      <Field
        id="page-content"
        label="Content"
        description="HTML is kept as written."
        className="md:col-span-2"
      >
        <Textarea
          id="page-content"
          rows={10}
          className="font-mono text-sm"
          value={draft.content}
          onChange={(event) => setDraft({ ...draft, content: event.target.value })}
        />
      </Field>
    </div>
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
      className="p-4"
      actions={
        ready && (
          <Button type="submit" form="page-form" disabled={form.saving || !form.draft.name.trim()}>
            <IconDeviceFloppy />
            {t('Save')}
          </Button>
        )
      }
    >
      {form.loading && <Spinner className="m-6" />}
      {form.notFound && <EmptyState icon={IconFileText} title={t('This page was not found')} />}
      {ready && (
        <form id="page-form" action={form.save} className="flex max-w-4xl flex-col gap-4">
          <PageSection title={t('Page')}>
            <PageFields form={form} />
          </PageSection>
          <PageSection title={t('Blocks')}>
            <div className="p-4">
              <BlocksEditor
                blocks={form.draft.blocks}
                onChange={(blocks) => form.setDraft({ ...form.draft, blocks })}
              />
            </div>
          </PageSection>
        </form>
      )}
    </ContentPage>
  );
};
