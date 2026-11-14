import { Input, Textarea } from 'erxes-ui';
import { CheckList } from '../../components/CheckList.tsx';
import { PageSection } from '../../components/ContentPage.tsx';
import { Field } from '../../components/Field.tsx';
import { humanize } from '../../lib/format.ts';
import { useT } from '../../lib/i18n.ts';
import { REACTIONS } from '../../lib/posts.ts';
import type { PostForm } from './usePostForm.ts';

const REACTION_ITEMS = REACTIONS.map((id) => ({ id, name: humanize(id) }));

/** Search engine text, media and the reactions readers may leave. */
export const PostSeoPanel = ({ form }: { form: PostForm }) => {
  const t = useT();
  const { draft, setDraft } = form;

  return (
    <PageSection title={t('Search and media')}>
      <div className="flex flex-col gap-4 p-4">
        <Field id="post-seo-title" label="SEO title" description="Left empty, the title is used.">
          <Input
            id="post-seo-title"
            value={draft.seoTitle}
            onChange={(event) => setDraft({ ...draft, seoTitle: event.target.value })}
          />
        </Field>
        <Field id="post-seo-description" label="SEO description">
          <Textarea
            id="post-seo-description"
            rows={2}
            value={draft.seoDescription}
            onChange={(event) => setDraft({ ...draft, seoDescription: event.target.value })}
          />
        </Field>
        <Field id="post-thumbnail" label="Thumbnail URL">
          <Input
            id="post-thumbnail"
            type="url"
            value={draft.thumbnailUrl}
            onChange={(event) => setDraft({ ...draft, thumbnailUrl: event.target.value })}
          />
        </Field>
        <Field id="post-video" label="Video URL">
          <Input
            id="post-video"
            type="url"
            value={draft.videoUrl}
            onChange={(event) => setDraft({ ...draft, videoUrl: event.target.value })}
          />
        </Field>
        <Field label="Reactions">
          <CheckList
            id="post-reactions"
            items={REACTION_ITEMS}
            value={draft.reactions}
            onChange={(ids) =>
              setDraft({ ...draft, reactions: REACTIONS.filter((value) => ids.includes(value)) })
            }
          />
        </Field>
      </div>
    </PageSection>
  );
};
