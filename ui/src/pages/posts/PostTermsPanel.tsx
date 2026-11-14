import { CheckList } from '../../components/CheckList.tsx';
import { ChoiceSelect } from '../../components/ChoiceSelect.tsx';
import { PageSection } from '../../components/ContentPage.tsx';
import { Field } from '../../components/Field.tsx';
import { useT } from '../../lib/i18n.ts';
import { useTerms } from '../../lib/terms.ts';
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
      <div className="flex flex-col gap-4 p-4">
        {types.length > 0 && (
          <Field label="Type">
            <ChoiceSelect
              label="Type"
              value={draft.type}
              choices={typeChoices}
              onChange={(type) => setDraft({ ...draft, type })}
            />
          </Field>
        )}
        <Field label="Categories">
          {categories.length ? (
            <CheckList
              id="post-categories"
              items={categories}
              value={draft.categoryIds}
              onChange={(categoryIds) => setDraft({ ...draft, categoryIds })}
            />
          ) : (
            <p className="text-sm text-muted-foreground">{t('No categories yet')}</p>
          )}
        </Field>
        <Field label="Tags">
          {tags.length ? (
            <CheckList
              id="post-tags"
              items={tags}
              value={draft.tagIds}
              onChange={(tagIds) => setDraft({ ...draft, tagIds })}
            />
          ) : (
            <p className="text-sm text-muted-foreground">{t('No tags yet')}</p>
          )}
        </Field>
      </div>
    </PageSection>
  );
};
