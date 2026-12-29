import { IconFileText } from '@tabler/icons-react';
import { Spinner } from 'erxes-ui';
import type { UseFormSetValue } from 'react-hook-form';
import { ActivityCard } from '~/components/ActivityCard.tsx';
import { KeptAt, UnsavedCopy } from '~/components/autosave/UnsavedCopy.tsx';
import { useAutosave, useKeepForm } from '~/components/autosave/useAutosave.ts';
import { CustomFieldCards } from '~/components/custom-fields/CustomFieldCards.tsx';
import { ChoiceField, TextareaField, TextInputField } from '~/components/FormFields.tsx';
import { RichTextField } from '~/components/RichTextField.tsx';
import {
  EditorColumns,
  type EditorTab,
  FormCard,
  FormPage,
  PageForm,
} from '~/components/FormPage.tsx';
import { EditLockDialog } from '~/components/locks/EditLockDialog.tsx';
import { ImageUrlField } from '~/components/media/ImageFields.tsx';
import { FilesCard } from '~/components/media/MediaCards.tsx';
import { SearchCard } from '~/components/SearchCard.tsx';
import { WritingContext } from '~/components/SpellCheck.tsx';
import { EmptyState } from '~/components/States.tsx';
import { TermPickField } from '~/components/TermPicker.tsx';
import { Translations } from '~/components/Translations.tsx';
import { useAccess } from '~/lib/access.tsx';
import { useSaveForm } from '~/lib/useSaveForm.ts';
import { useT } from '~/i18n/i18n.ts';
import { customProblems, groupFields } from '~/lib/customFields.ts';
import { humanize } from '~/lib/format.ts';
import {
  blocksOf,
  NO_PARENT,
  PAGE_STATUSES,
  type PageDraft,
  PageDraftSchema,
  type PageValues,
  withKept,
} from '~/lib/pages.ts';
import { PAGE_TIMELINE } from '~/lib/records.ts';
import { websitePath } from '~/lib/website.ts';
import { HistoryCard } from '@/revisions/HistoryCard.tsx';
import { useRestore } from '@/revisions/useRestore.ts';
import { PAGE_LABELS, type RevisionText } from '@/revisions/VersionDialog.tsx';
import { BlocksEditor } from './BlocksEditor.tsx';
import { type PageForm as Loaded, usePageForm } from './usePageForm.ts';

const STATUS_CHOICES = PAGE_STATUSES.map((value) => ({ value, label: humanize(value) }));

/** The tabs beside the body: where the page sits and whether it is live, then its media. */
const pageTabs = (form: Loaded, restore: (text: RevisionText) => void): EditorTab[] => [
  {
    value: 'page',
    label: 'Page',
    content: (
      <FormCard
        title="Publishing"
        description="Whether it is on the website, and where it sits among the pages."
      >
        <ChoiceField
          name="status"
          label="Status"
          choices={STATUS_CHOICES}
          hint="A draft stays off the website until it is published."
        />
        {/* The API refuses a parent under the page itself. */}
        <TermPickField
          name="parentId"
          label="Parent"
          websiteId={form.websiteId}
          kind="page"
          placeholder="Parent"
          none={{ value: NO_PARENT, label: 'No parent' }}
          exclude={form.page ? [form.page.id] : []}
        />
        <TextareaField name="description" label="Description" rows={3} />
      </FormCard>
    ),
  },
  {
    value: 'media',
    label: 'Media',
    content: (
      <>
        <FormCard title="Cover image" description="Shown at the top of the page.">
          <ImageUrlField name="coverImage" label="Cover image" hideLabel />
        </FormCard>
        <FilesCard />
      </>
    ),
  },
  {
    value: 'seo',
    label: 'SEO',
    content: (
      <SearchCard
        title="name"
        description="description"
        hints={{
          title: "The page's name until you change it.",
          description: "The page's description until you change it.",
        }}
      />
    ),
  },
  ...(form.page
    ? [
        {
          value: 'history',
          label: 'History',
          content: (
            <HistoryCard
              owner={{ pageId: form.page.id }}
              labels={PAGE_LABELS}
              language={form.website?.language ?? ''}
              onRestore={restore}
            />
          ),
        },
      ]
    : []),
];

/** Where a saved version's text and blocks go in the form. */
const fillPage = (setValue: UseFormSetValue<PageValues>) => (text: RevisionText) => {
  const dirty = { shouldDirty: true };

  setValue('name', text.title, dirty);
  setValue('content', text.content, dirty);
  setValue('description', text.excerpt, dirty);
  setValue('seoTitle', text.seoTitle, dirty);
  setValue('seoDescription', text.seoDescription, dirty);
  setValue('blocks', blocksOf(text.pageItems), dirty);
};

/** The page's fields, its body and its blocks in one form, saved by the bar at the bottom. */
const PageEditor = ({ form }: { form: Loaded }) => {
  const shown = groupFields(form.customGroups);

  const schema = PageDraftSchema.superRefine((draft, ctx) => {
    for (const [id, message] of Object.entries(customProblems(shown, draft.custom))) {
      ctx.addIssue({ code: 'custom', path: ['custom', id], message });
    }
  });

  const { can } = useAccess();

  const autosave = useAutosave(
    {
      websiteId: form.websiteId,
      objectType: 'page',
      objectId: form.page?.id ?? null,
      language: form.website?.language ?? '',
    },
    can('website.manage'),
  );

  const saving = useSaveForm({
    schema,
    defaults: form.saved,
    save: async (draft: PageDraft) => {
      await form.save(draft);
      await autosave.forget();
    },
  });

  const values = saving.form;
  const { restored, restore, renew } = useRestore(fillPage(values.setValue));

  useKeepForm(values, autosave);

  return (
    <PageForm
      form={values}
      onSubmit={saving.onSubmit}
      saving={saving.saving}
      note={<KeptAt autosave={autosave} />}
    >
      <UnsavedCopy
        autosave={autosave}
        savedAt={form.page?.updatedAt}
        onRestore={(kept) => {
          values.reset(withKept(values.getValues(), kept), { keepDefaultValues: true });
          renew();
        }}
      />
      <EditorColumns
        title={
          <FormCard title="Page" description="Its name and address.">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="min-w-0 lg:col-span-2">
                <TextInputField name="name" label="Name" />
              </div>
              <TextInputField
                name="slug"
                label="Slug"
                hint="Left empty on a new page, it follows the name."
              />
            </div>
          </FormCard>
        }
        tabs={pageTabs(form, restore)}
      >
        {/* The body is long, so it takes the card's full width under the card's own title. */}
        <FormCard
          title="Content"
          description="Type / for headings, lists, tables, images and files."
          grow
        >
          <RichTextField key={restored} name="content" label="Content" hideLabel tall />
        </FormCard>
        <CustomFieldCards groups={form.customGroups} />
        <BlocksEditor key={`blocks-${restored}`} />
      </EditorColumns>
    </PageForm>
  );
};

/** `pages/detail` and `pages/detail/:pageId`: one form for a new page and an existing one. */
export const PageFormPage = () => {
  const t = useT();
  const form = usePageForm();
  const ready = !form.loading && !form.notFound;

  return (
    <FormPage
      icon={IconFileText}
      width="full"
      crumbs={[
        { label: form.website?.name ?? 'Website', to: websitePath(form.websiteId, 'posts') },
        { label: 'Pages', to: websitePath(form.websiteId, 'pages') },
        { label: form.page?.name ?? (form.loading ? 'Page' : 'New page') },
      ]}
    >
      {form.loading && <Spinner className="m-6" />}
      {form.notFound && <EmptyState icon={IconFileText} title={t('This page was not found')} />}
      {ready && form.page && (
        <EditLockDialog
          key={form.page.id}
          objectType="page"
          objectId={form.page.id}
          backTo={websitePath(form.websiteId, 'pages')}
        />
      )}
      {ready && (
        <WritingContext
          value={{ websiteId: form.websiteId, language: form.website?.language ?? '' }}
        >
          <PageEditor key={form.page?.id ?? 'new'} form={form} />
        </WritingContext>
      )}
      {ready && form.page && (form.website?.languages.length ?? 0) > 1 && (
        // Its own form, saved apart from the page's: the page's Save is for the page.
        <FormCard
          title="Translations"
          description="The page's name, description, address, search text and custom fields in the website's other languages."
        >
          <Translations
            objectType="page"
            objectId={form.page.id}
            websiteId={form.websiteId}
            layout="page"
            custom={{
              owner: { kind: 'page', id: form.page.id, parentId: form.page.parentId },
              base: form.page.customFieldsData,
            }}
          />
        </FormCard>
      )}
      {ready && form.page && <ActivityCard type={PAGE_TIMELINE} id={form.page.id} />}
    </FormPage>
  );
};
