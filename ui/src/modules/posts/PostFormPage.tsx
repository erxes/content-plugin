import { IconNews, IconTrash } from '@tabler/icons-react';
import { Button, Spinner } from 'erxes-ui';
import { useId } from 'react';
import { type UseFormSetValue, useWatch } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { ActivityCard } from '~/components/ActivityCard.tsx';
import { KeptAt, UnsavedCopy } from '~/components/autosave/UnsavedCopy.tsx';
import { CustomFieldCards } from '~/components/custom-fields/CustomFieldCards.tsx';
import {
  EditorColumns,
  type EditorTab,
  FormCard,
  FormPage,
  PageForm,
} from '~/components/FormPage.tsx';
import { LanguageSelect } from '~/components/LanguageSelect.tsx';
import { EditLockDialog } from '~/components/locks/EditLockDialog.tsx';
import { FilesCard } from '~/components/media/MediaCards.tsx';
import { WritingContext } from '~/components/SpellCheck.tsx';
import { EmptyState } from '~/components/States.tsx';
import { useAccess } from '~/lib/access.tsx';
import { useT } from '~/i18n/i18n.ts';
import { type Post, type PostDraft, withKept } from '~/lib/posts.ts';
import { POST_TIMELINE } from '~/lib/records.ts';
import { isNewsroom, useWebsiteQuery, websitePath } from '~/lib/website.ts';
import { ReviewCard } from '@/reviews/ReviewCard.tsx';
import { HistoryCard } from '@/revisions/HistoryCard.tsx';
import { useRestore } from '@/revisions/useRestore.ts';
import { POST_LABELS, type RevisionText } from '@/revisions/VersionDialog.tsx';
import { PostActionBar } from './PostActionBar.tsx';
import { PostPreview } from './PostPreview.tsx';
import { PostPublicUrlButton } from './PostPublicUrlButton.tsx';
import { PostPublishPanel } from './PostPublishPanel.tsx';
import { PostSeoPanel, PostThumbnailPanel } from './PostSeoPanel.tsx';
import { PostWatermarkCard } from './PostWatermarkCard.tsx';
import { PostCategoriesCard, PostTermsPanel } from './PostTermsPanel.tsx';
import { PostContentCard, PostSummaryCard, PostTitleCard } from './PostTextFields.tsx';
import { usePostActions } from './usePostActions.ts';
import { type PostForm, usePostForm } from './usePostForm.ts';
import { usePostSave } from './usePostSave.ts';

/** Where a saved version's text goes in the form. */
const fillPost = (setValue: UseFormSetValue<PostDraft>) => (text: RevisionText) => {
  for (const field of ['title', 'content', 'excerpt', 'seoTitle', 'seoDescription'] as const) {
    setValue(field, text[field], { shouldDirty: true });
  }
};

type Crumbs = { label: string; to?: string }[];

/** Moving the post to the Trash: its own card, apart from Save. */
const DeletePostCard = ({ post }: { post: Post }) => {
  const t = useT();
  const navigate = useNavigate();
  const actions = usePostActions(post.websiteId);

  return (
    <FormCard
      title="Move to trash"
      description="It leaves the website and the lists. The trash keeps it for 30 days, to restore or delete forever."
      actions={
        <Button
          type="button"
          variant="destructive"
          size="sm"
          onClick={() =>
            actions.trash(post, () => void navigate(websitePath(post.websiteId, 'posts')))
          }
        >
          <IconTrash />
          {t('Move to trash')}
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

/**
 * The Post tab: its review, publishing, categories, summary and terms, then deleting it. Status and terms
 * belong to the post, so they change in the default language only.
 */
const PostSettings = ({ form, restored }: { form: PostForm; restored: number }) => {
  const { can } = useAccess();
  const { post } = form;
  const newsroom = isNewsroom(useWebsiteQuery(form.websiteId));

  return (
    <>
      {form.isDefault && newsroom && <ReviewCard post={post} websiteId={form.websiteId} />}
      {form.isDefault && <PostPublishPanel post={post} />}
      {form.isDefault && <PostCategoriesCard websiteId={form.websiteId} />}
      <PostSummaryCard key={restored} />
      {form.isDefault ? (
        <PostTermsPanel websiteId={form.websiteId} />
      ) : (
        <FormCard
          title="In every language"
          description="Status, categories and media are the same in every language."
        />
      )}
      {post && can('post.delete') && <DeletePostCard post={post} />}
    </>
  );
};

/** The tabs beside the body: media is the post's, search text and the history the language's. */
const postTabs = (
  form: PostForm,
  restored: number,
  restore: (text: RevisionText) => void,
): EditorTab[] => [
  { value: 'post', label: 'Post', content: <PostSettings form={form} restored={restored} /> },
  ...(form.isDefault
    ? [
        {
          value: 'media',
          label: 'Media',
          content: (
            <>
              <PostThumbnailPanel />
              <PostWatermarkCard post={form.post} />
              <FilesCard />
            </>
          ),
        },
      ]
    : []),
  {
    value: 'seo',
    label: 'SEO',
    content: <PostSeoPanel websiteId={form.websiteId} isDefault={form.isDefault} />,
  },
  ...(form.post
    ? [
        {
          value: 'history',
          label: 'History',
          content: (
            <HistoryCard
              owner={{ postId: form.post.id }}
              labels={POST_LABELS}
              language={form.language}
              onRestore={restore}
            />
          ),
        },
      ]
    : []),
];

/** One language's form: the title row, the body, and the post's settings in tabs beside it. */
const PostEditor = ({ form, crumbs }: { form: PostForm; crumbs: Crumbs }) => {
  const saving = usePostSave(form);
  const values = saving.form;
  const { restored, restore, renew } = useRestore(fillPost(values.setValue));
  const { post } = form;
  const formId = useId();

  return (
    <FormPage
      icon={IconNews}
      crumbs={crumbs}
      width="full"
      actions={
        <>
          <PostPreview
            form={values}
            post={post}
            language={form.language}
            onSaveDraft={saving.saveDraft}
          />
          <PostPublicUrlButton
            url={form.publicUrl}
            postId={form.post?.id}
            language={form.language}
          />
          <LanguageSelect
            languages={form.languages}
            value={form.language}
            onChange={(next) =>
              form.setLanguage(next, values.formState.isDirty ? values.getValues() : undefined)
            }
          />
          <PostActionBar
            form={values}
            formId={formId}
            saving={saving.saving}
            post={post}
            onReview={saving.sendForReview}
          />
        </>
      }
    >
      <UnsavedCopy
        autosave={saving.autosave}
        savedAt={post?.updatedAt}
        onRestore={(kept) => {
          values.reset(withKept(values.getValues(), kept), { keepDefaultValues: true });
          renew();
        }}
      />
      <PageForm
        id={formId}
        form={values}
        onSubmit={saving.onSubmit}
        saving={saving.saving}
        unsaved={form.hasStash}
      >
        <EditorColumns
          title={
            <PostTitleCard
              key={restored}
              isDefault={form.isDefault}
              note={<KeptAt autosave={saving.autosave} />}
            />
          }
          tabs={postTabs(form, restored, restore)}
        >
          <PostContentCard key={restored} />
          <PostCustomFields form={form} />
        </EditorColumns>
      </PageForm>
      {/* Outside the form: core's timeline has a search box, and Enter there must not save. */}
      {post && <ActivityCard type={POST_TIMELINE} id={post.id} />}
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
      <WritingContext value={{ websiteId: form.websiteId, language: form.language }}>
        <PostEditor
          key={`${form.post?.id ?? 'new'}-${form.language}`}
          form={form}
          crumbs={crumbs}
        />
      </WritingContext>
    </>
  );
};
