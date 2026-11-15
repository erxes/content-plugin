import { IconNews, IconTrash } from '@tabler/icons-react';
import { Button, Spinner } from 'erxes-ui';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ContentPage, PageSection } from '~/components/ContentPage.tsx';
import { MoreMenu } from '~/components/list/RowMenu.tsx';
import { LanguageSelect } from '~/components/LanguageSelect.tsx';
import { EmptyState } from '~/components/States.tsx';
import { useAccess } from '~/lib/access.tsx';
import { useT } from '~/i18n/i18n.ts';
import { draftProblems } from '~/lib/posts.ts';
import { websitePath } from '~/lib/website.ts';
import { PostPublishPanel } from './PostPublishPanel.tsx';
import { PostSeoPanel } from './PostSeoPanel.tsx';
import { PostTermsPanel } from './PostTermsPanel.tsx';
import { PostTextFields } from './PostTextFields.tsx';
import { usePostActions } from './usePostActions.ts';
import { type PostForm, usePostForm } from './usePostForm.ts';

const FORM_ID = 'post-form';

/** The language shown, Delete behind More, and Save. */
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
      <MoreMenu
        actions={
          post && can('post.delete')
            ? [
                {
                  label: 'Delete',
                  icon: IconTrash,
                  destructive: true,
                  onClick: () =>
                    actions.remove(post, () => void navigate(websitePath(form.websiteId, 'posts'))),
                },
              ]
            : []
        }
      />
      <Button type="submit" form={FORM_ID} disabled={form.saving} onClick={onTry}>
        {form.saving && <Spinner size="sm" />}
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
  const problems = draftProblems(form.draft);
  const shown = tried ? problems : {};
  const crumbs = [
    { label: form.website?.name ?? 'Website', to: '/content/cms' },
    { label: 'Posts', to: websitePath(form.websiteId, 'posts') },
    { label: form.post ? form.post.title || 'Untitled' : 'New post' },
  ];

  if (form.loading || form.notFound) {
    return (
      <ContentPage icon={IconNews} crumbs={crumbs}>
        {form.loading ? (
          <Spinner className="m-6" />
        ) : (
          <EmptyState icon={IconNews} title={t('This post was not found')} />
        )}
      </ContentPage>
    );
  }

  return (
    <ContentPage
      icon={IconNews}
      crumbs={crumbs}
      actions={<Actions form={form} onTry={() => setTried(true)} />}
    >
      {/* A long body beside its settings, as a product editor keeps its rows beside the preview. */}
      <form
        id={FORM_ID}
        action={() => {
          if (!Object.keys(problems).length) form.save();
        }}
        noValidate
        className="grid grid-cols-1 items-start lg:grid-cols-[minmax(0,1fr)_24rem]"
      >
        <div className="flex min-w-0 flex-col">
          <PostTextFields form={form} problems={shown} />
        </div>
        <aside className="flex flex-col border-l">
          {form.isDefault ? (
            <>
              <PostPublishPanel form={form} problems={shown} />
              <PostTermsPanel form={form} />
              <PostSeoPanel form={form} />
            </>
          ) : (
            <PageSection>
              <p className="py-2 text-xs text-muted-foreground">
                {t('Status, categories and media are the same in every language.')}
              </p>
            </PageSection>
          )}
        </aside>
      </form>
    </ContentPage>
  );
};
