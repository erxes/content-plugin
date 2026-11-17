import { IconNews, IconTrash } from '@tabler/icons-react';
import { Button, Spinner } from 'erxes-ui';
import { useNavigate } from 'react-router-dom';
import { ActivityCard } from '~/components/ActivityCard.tsx';
import { FormCard, FormColumns, FormPage, PageForm } from '~/components/FormPage.tsx';
import { LanguageSelect } from '~/components/LanguageSelect.tsx';
import { EmptyState } from '~/components/States.tsx';
import { useAccess } from '~/lib/access.tsx';
import { useSaveForm } from '~/lib/useSaveForm.ts';
import { useT } from '~/i18n/i18n.ts';
import { type Post, PostDraftSchema } from '~/lib/posts.ts';
import { POST_TIMELINE } from '~/lib/records.ts';
import { websitePath } from '~/lib/website.ts';
import { PostPublishPanel } from './PostPublishPanel.tsx';
import { PostSeoPanel } from './PostSeoPanel.tsx';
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

/** One language's form: the text in the main column, what the post shares beside it. */
const PostEditor = ({ form, crumbs }: { form: PostForm; crumbs: Crumbs }) => {
  const { can } = useAccess();

  const saving = useSaveForm({
    schema: PostDraftSchema,
    defaults: form.saved,
    changes: form.stashed,
    save: form.save,
  });

  const values = saving.form;

  return (
    <FormPage
      icon={IconNews}
      crumbs={crumbs}
      wide
      actions={
        <LanguageSelect
          languages={form.languages}
          value={form.language}
          onChange={(next) =>
            form.setLanguage(next, values.formState.isDirty ? values.getValues() : undefined)
          }
        />
      }
    >
      <PageForm form={values} onSubmit={saving.onSubmit} saving={saving.saving}>
        <FormColumns
          aside={
            form.isDefault ? (
              <>
                <PostPublishPanel post={form.post} />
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
          <PostTextFields isDefault={form.isDefault} />
        </FormColumns>
      </PageForm>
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
    { label: form.website?.name ?? 'Website', to: '/content/cms' },
    { label: 'Posts', to: websitePath(form.websiteId, 'posts') },
    { label: form.post ? form.post.title || 'Untitled' : 'New post' },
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
    <PostEditor key={`${form.post?.id ?? 'new'}-${form.language}`} form={form} crumbs={crumbs} />
  );
};
