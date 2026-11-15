import { IconAlignLeft, IconLetterCase, IconLink } from '@tabler/icons-react';
import { Input, Textarea } from 'erxes-ui';
import { PageSection } from '~/components/ContentPage.tsx';
import { FormRow } from '~/components/FormSheet.tsx';
import { useT } from '~/i18n/i18n.ts';
import type { DraftProblems } from '~/lib/posts.ts';
import type { PostForm } from './usePostForm.ts';

/** Title, address, summary and body: the text each language has its own of. */
export const PostTextFields = ({ form, problems }: { form: PostForm; problems: DraftProblems }) => {
  const t = useT();
  const { draft, setDraft, isDefault } = form;

  return (
    <>
      <PageSection title={t('Post')}>
        <FormRow
          id="post-title"
          label="Title"
          icon={IconLetterCase}
          required
          error={problems.title}
        >
          <Input
            id="post-title"
            required
            value={draft.title}
            onChange={(event) => setDraft({ ...draft, title: event.target.value })}
          />
        </FormRow>
        {isDefault && (
          <FormRow
            id="post-slug"
            label="Slug"
            icon={IconLink}
            hint="Left empty, it follows the title."
          >
            <Input
              id="post-slug"
              value={draft.slug}
              onChange={(event) => setDraft({ ...draft, slug: event.target.value })}
            />
          </FormRow>
        )}
        <FormRow
          id="post-excerpt"
          label="Excerpt"
          icon={IconAlignLeft}
          hint="Left empty, it is the content's start."
        >
          <Textarea
            id="post-excerpt"
            rows={3}
            value={draft.excerpt}
            onChange={(event) => setDraft({ ...draft, excerpt: event.target.value })}
          />
        </FormRow>
      </PageSection>
      {/* The body is long, so it spans the column under its heading rather than sitting in a row. */}
      <PageSection title={t('Content')}>
        <Textarea
          id="post-content"
          aria-label={t('Content')}
          rows={18}
          className="font-mono text-xs"
          value={draft.content}
          onChange={(event) => setDraft({ ...draft, content: event.target.value })}
        />
        <p className="text-xs text-muted-foreground">{t('HTML is kept as written.')}</p>
      </PageSection>
    </>
  );
};
