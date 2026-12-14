import { IconExternalLink, IconNews, IconTrash } from '@tabler/icons-react';
import { Button, Spinner } from 'erxes-ui';
import { useWatch } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { ActivityCard } from '~/components/ActivityCard.tsx';
import { CustomFieldCards } from '~/components/custom-fields/CustomFieldCards.tsx';
import { FormCard, FormColumns, FormPage, PageForm } from '~/components/FormPage.tsx';
import { LanguageSelect } from '~/components/LanguageSelect.tsx';
import { EditLockDialog } from '~/components/locks/EditLockDialog.tsx';
import { FilesCard, MediaCard } from '~/components/media/MediaCards.tsx';
import { EmptyState } from '~/components/States.tsx';
import { useAccess } from '~/lib/access.tsx';
import { useSaveForm } from '~/lib/useSaveForm.ts';
import { useT } from '~/i18n/i18n.ts';
import { customProblems, groupFields } from '~/lib/customFields.ts';
import { type Post, type PostDraft, PostDraftSchema } from '~/lib/posts.ts';
import { POST_TIMELINE } from '~/lib/records.ts';
import { websitePath } from '~/lib/website.ts';
import { ReviewCard } from '@/reviews/ReviewCard.tsx';
import { HistoryCard } from '@/revisions/HistoryCard.tsx';
import { useRestore } from '@/revisions/useRestore.ts';
import { PostPublishPanel } from './PostPublishPanel.tsx';
import { PostSeoPanel, PostThumbnailPanel } from './PostSeoPanel.tsx';
import { PostTermsPanel } from './PostTermsPanel.tsx';
import { PostTextFields } from './PostTextFields.tsx';
import { usePostActions } from './usePostActions.ts';
import { type PostForm, usePostForm } from './usePostForm.ts';

type Crumbs = { label: string; to?: string }[];

/** Deleting the post, after a confirmation: its own card, apart from Save. */
const DeletePostCard = ({ post }: { post: Post }) => {
  const t = useT();
  const navigate = useNavigate();
  const actions = usePostActions(post.websiteId);

  return (
    <FormCard
      title="Delete post"
      description="Its translations go too. This cannot be undone."
      actions={
        <Button
          type="button"
          variant="destructive"
          size="sm"
          onClick={() =>
            actions.remove(post, () => void navigate(websitePath(post.websiteId, 'posts')))
          }
        >
          <IconTrash />
          {t('Delete post')}
        </Button>
      }
    />
  );
};

/** The custom fields of the groups that show on the post, following its type and categories. */
const PostCustomFields = ({ form }: { form: PostForm }) => {
  const type = useWatch<PostDraft, 'type'>({ name: 'type' });
  const categoryIds = useWatch<PostDraft, 'categoryIds'>({ name: 'categoryIds' });

  return (
    <CustomFieldCards
      groups={form.customGroupsFor({ type, categoryIds })}
      description={
        form.isDefault
          ? undefined
          : "This language's own values once saved: later changes in the default language don't reach them."
      }
    />
  );
};

/** The published post on the website, in a new tab. */
const OpenOnWebsite = ({ url }: { url: string }) => {
  const t = useT();
  const label = t('Open on the website');

  return (
    <Button
      variant="outline"
      render={<a href={url} target="_blank" rel="noopener noreferrer" aria-label={label} />}
    >
      <IconExternalLink />
      {label}
    </Button>
  );
};

/** One language's form: the text in the main column, what the post shares beside it. */
const PostEditor = ({ form, crumbs }: { form: PostForm; crumbs: Crumbs }) => {
  const { can } = useAccess();

  // Custom values are checked against the groups that show on the post as it is being saved.
  const schema = PostDraftSchema.superRefine((draft, ctx) => {
    const problems = customProblems(groupFields(form.customGroupsFor(draft)), draft.custom);

    for (const [id, message] of Object.entries(problems)) {
      ctx.addIssue({ code: 'custom', path: ['custom', id], message });
    }
  });

  const saving = useSaveForm({
    schema,
    defaults: form.saved,
    changes: form.stashed,
    save: form.save,
  });

  const values = saving.form;
  const { restored, restore } = useRestore(values.setValue, form.isDefault);

  return (
    <FormPage
      icon={IconNews}
      crumbs={crumbs}
      wide
      actions={
        <>
          {form.publicUrl && <OpenOnWebsite url={form.publicUrl} />}
          <LanguageSelect
            languages={form.languages}
            value={form.language}
            onChange={(next) =>
              form.setLanguage(next, values.formState.isDirty ? values.getValues() : undefined)
            }
          />
        </>
      }
    >
      <PageForm form={values} onSubmit={saving.onSubmit} saving={saving.saving}>
        <FormColumns
          aside={
            form.isDefault ? (
              <>
                {form.post && <ReviewCard post={form.post} />}
                <PostPublishPanel post={form.post} />
                <PostThumbnailPanel />
                <PostTermsPanel websiteId={form.websiteId} />
                <PostSeoPanel />
              </>
            ) : (
              <FormCard
                title="In every language"
                description="Status, categories and media are the same in every language."
              />
            )
          }
        >
          <PostTextFields key={restored} isDefault={form.isDefault} />
          {/* Media belong to the post, so they change in the default language, as status does. */}
          {form.isDefault && (
            <>
              <MediaCard />
              <FilesCard />
            </>
          )}
          <PostCustomFields form={form} />
        </FormColumns>
      </PageForm>
      {form.post && (
        <HistoryCard
          postId={form.post.id}
          language={form.language}
          isDefault={form.isDefault}
          onRestore={restore}
        />
      )}
      {form.post && <ActivityCard type={POST_TIMELINE} id={form.post.id} />}
      {form.post && can('post.delete') && <DeletePostCard post={form.post} />}
    </FormPage>
  );
};

/** `posts/add` and `posts/detail/:postId`: one form for writing and editing, per language. */
export const PostFormPage = () => {
  const t = useT();
  const form = usePostForm();

  const crumbs = [
    { label: form.website?.name ?? 'Website', to: websitePath(form.websiteId, 'posts') },
    { label: form.list.label, to: websitePath(form.websiteId, form.list.path) },
    {
      label: form.post
        ? form.post.title || 'Untitled'
        : form.list.item
          ? t('New {{name}}', { name: form.list.item })
          : 'New post',
    },
  ];

  if (form.loading || form.notFound) {
    return (
      <FormPage icon={IconNews} crumbs={crumbs}>
        {form.loading ? (
          <Spinner className="m-6" />
        ) : (
          <EmptyState icon={IconNews} title={t('This post was not found')} />
        )}
      </FormPage>
    );
  }

  return (
    <>
      {form.post && (
        <EditLockDialog
          key={form.post.id}
          objectType="post"
          objectId={form.post.id}
          backTo={websitePath(form.websiteId, form.list.path)}
        />
      )}
      <PostEditor key={`${form.post?.id ?? 'new'}-${form.language}`} form={form} crumbs={crumbs} />
    </>
  );
};
