import { IconCategory, IconLayoutList, IconTags } from '@tabler/icons-react';
import { ChoiceSelect } from '~/components/ChoiceSelect.tsx';
import { PageSection } from '~/components/ContentPage.tsx';
import { FormRow } from '~/components/FormSheet.tsx';
import { MultiPick } from '~/components/MultiPick.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useTerms } from '~/lib/terms.ts';
import type { PostForm } from './usePostForm.ts';

/** The post's type, categories and tags. */
export const PostTermsPanel = ({ form }: { form: PostForm }) => {
  const t = useT();
  const { types, categories, tags } = useTerms(form.websiteId);
  const { draft, setDraft } = form;
  const typeChoices = [
    { value: 'post', label: 'Post' },
    ...types.map((type) => ({ value: type.code, label: type.label })),
  ];

  return (
    <PageSection title={t('Organise')}>
      {types.length > 0 && (
        <FormRow label="Type" icon={IconLayoutList}>
          <ChoiceSelect
            label="Type"
            value={draft.type}
            choices={typeChoices}
            onChange={(type) => setDraft({ ...draft, type })}
          />
        </FormRow>
      )}
      <FormRow id="post-categories" label="Categories" icon={IconCategory}>
        <MultiPick
          id="post-categories"
          items={categories.map((item) => ({ value: item.id, label: item.name }))}
          value={draft.categoryIds}
          onChange={(categoryIds) => setDraft({ ...draft, categoryIds })}
          placeholder={categories.length ? 'Pick categories' : 'No categories yet'}
        />
      </FormRow>
      <FormRow id="post-tags" label="Tags" icon={IconTags}>
        <MultiPick
          id="post-tags"
          items={tags.map((item) => ({ value: item.id, label: item.name }))}
          value={draft.tagIds}
          onChange={(tagIds) => setDraft({ ...draft, tagIds })}
          placeholder={tags.length ? 'Pick tags' : 'No tags yet'}
        />
      </FormRow>
    </PageSection>
  );
};
