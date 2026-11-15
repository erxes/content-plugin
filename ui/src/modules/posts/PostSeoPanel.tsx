import { IconHeart, IconPhoto, IconSearch, IconTextCaption, IconVideo } from '@tabler/icons-react';
import { Input, Textarea } from 'erxes-ui';
import { PageSection } from '~/components/ContentPage.tsx';
import { FormRow } from '~/components/FormSheet.tsx';
import { MultiPick } from '~/components/MultiPick.tsx';
import { humanize } from '~/lib/format.ts';
import { useT } from '~/i18n/i18n.ts';
import { REACTIONS } from '~/lib/posts.ts';
import type { PostForm } from './usePostForm.ts';

const REACTION_ITEMS = REACTIONS.map((value) => ({ value, label: humanize(value) }));

/** Search engine text, media and the reactions readers may leave. */
export const PostSeoPanel = ({ form }: { form: PostForm }) => {
  const t = useT();
  const { draft, setDraft } = form;

  return (
    <PageSection title={t('Search and media')}>
      <FormRow
        id="post-seo-title"
        label="SEO title"
        icon={IconSearch}
        hint="Left empty, the title is used."
      >
        <Input
          id="post-seo-title"
          value={draft.seoTitle}
          onChange={(event) => setDraft({ ...draft, seoTitle: event.target.value })}
        />
      </FormRow>
      <FormRow id="post-seo-description" label="SEO description" icon={IconTextCaption}>
        <Textarea
          id="post-seo-description"
          rows={2}
          value={draft.seoDescription}
          onChange={(event) => setDraft({ ...draft, seoDescription: event.target.value })}
        />
      </FormRow>
      <FormRow id="post-thumbnail" label="Thumbnail URL" icon={IconPhoto}>
        <Input
          id="post-thumbnail"
          type="url"
          value={draft.thumbnailUrl}
          onChange={(event) => setDraft({ ...draft, thumbnailUrl: event.target.value })}
        />
      </FormRow>
      <FormRow id="post-video" label="Video URL" icon={IconVideo}>
        <Input
          id="post-video"
          type="url"
          value={draft.videoUrl}
          onChange={(event) => setDraft({ ...draft, videoUrl: event.target.value })}
        />
      </FormRow>
      <FormRow id="post-reactions" label="Reactions" icon={IconHeart}>
        <MultiPick
          id="post-reactions"
          items={REACTION_ITEMS}
          value={draft.reactions}
          onChange={(ids) =>
            setDraft({ ...draft, reactions: REACTIONS.filter((value) => ids.includes(value)) })
          }
          placeholder="Pick reactions"
        />
      </FormRow>
    </PageSection>
  );
};
