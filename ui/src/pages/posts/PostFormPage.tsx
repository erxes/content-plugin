import { IconDeviceFloppy, IconNews, IconTrash } from '@tabler/icons-react';
import { Button, Spinner } from 'erxes-ui';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ContentPage, PageSection } from '../../components/ContentPage.tsx';
import { LanguageSelect } from '../../components/LanguageSelect.tsx';
import { EmptyState } from '../../components/States.tsx';
import { StatusBadge } from '../../components/StatusBadge.tsx';
import { useAccess } from '../../lib/access.tsx';
import { useT } from '../../lib/i18n.ts';
import { draftProblem } from '../../lib/posts.ts';
import { websitePath } from '../../lib/website.ts';
import { PostPublishPanel } from './PostPublishPanel.tsx';
import { PostSeoPanel } from './PostSeoPanel.tsx';
import { PostTermsPanel } from './PostTermsPanel.tsx';
import { PostTextFields } from './PostTextFields.tsx';
import { usePostActions } from './usePostActions.ts';
import { type PostForm, usePostForm } from './usePostForm.ts';

const Actions = ({ form, onTry }: { form: PostForm; onTry: () => void }) => {
  const t = useT();
  const navigate = useNavigate();
  const { can } = useAccess();
  const actions = usePostActions(form.websiteId);
  const { post } = form;

  return (
    <>
      <LanguageSelect
        languages={form.languages}
        value={form.language}
        onChange={form.setLanguage}
      />
      {post && can('post.delete') && (
        <Button
          variant="outline"
          onClick={() =>
            actions.remove(post, () => void navigate(websitePath(form.websiteId, 'posts')))
          }
        >
          <IconTrash />
          {t('Delete')}
        </Button>
      )}
      <Button type="submit" form="post-form" disabled={form.saving} onClick={onTry}>
        <IconDeviceFloppy />
        {t('Save')}
      </Button>
    </>
  );
};

/** `posts/add` and `posts/detail/:postId`: one form for writing and editing. */
export const PostFormPage = () => {
  const t = useT();
  const form = usePostForm();
  const [tried, setTried] = useState(false);
  const problem = draftProblem(form.draft);
  const crumbs = [
    { label: form.website?.name ?? 'Website', to: '/content/cms' },
    { label: 'Posts', to: websitePath(form.websiteId, 'posts') },
    { label: form.post ? form.post.title || 'Untitled' : 'New post' },
  ];

  if (form.loading) return <Spinner className="m-6" />;
  if (form.notFound) return <EmptyState icon={IconNews} title={t('This post was not found')} />;

  return (
    <ContentPage
      icon={IconNews}
      crumbs={crumbs}
      className="p-4"
      actions={<Actions form={form} onTry={() => setTried(true)} />}
    >
      <form
        id="post-form"
        action={() => {
          if (!problem) form.save();
        }}
        noValidate
        className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_20rem]"
      >
        <PageSection title={form.post && <StatusBadge status={form.post.status} />} className="p-4">
          {tried && problem && (
            <p role="alert" className="mb-3 text-sm text-destructive">
              {t(problem)}
            </p>
          )}
          <PostTextFields form={form} />
        </PageSection>
        {form.isDefault ? (
          <div className="flex flex-col gap-4">
            <PostPublishPanel form={form} />
            <PostTermsPanel form={form} />
            <PostSeoPanel form={form} />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {t('Status, categories and media are the same in every language.')}
          </p>
        )}
      </form>
    </ContentPage>
  );
};
