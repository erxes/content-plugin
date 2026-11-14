import { Input, Textarea } from 'erxes-ui';
import { Field } from '../../components/Field.tsx';
import type { PostForm } from './usePostForm.ts';

/** Title, address, body and summary: the text each language has its own of. */
export const PostTextFields = ({ form }: { form: PostForm }) => {
  const { draft, setDraft, isDefault } = form;

  return (
    <div className="flex flex-col gap-4">
      <Field id="post-title" label="Title">
        <Input
          id="post-title"
          required
          value={draft.title}
          onChange={(event) => setDraft({ ...draft, title: event.target.value })}
        />
      </Field>
      {isDefault && (
        <Field id="post-slug" label="Slug" description="Left empty, it follows the title.">
          <Input
            id="post-slug"
            value={draft.slug}
            onChange={(event) => setDraft({ ...draft, slug: event.target.value })}
          />
        </Field>
      )}
      <Field id="post-content" label="Content" description="HTML is kept as written.">
        <Textarea
          id="post-content"
          rows={16}
          className="font-mono text-sm"
          value={draft.content}
          onChange={(event) => setDraft({ ...draft, content: event.target.value })}
        />
      </Field>
      <Field id="post-excerpt" label="Excerpt" description="Left empty, it is the content's start.">
        <Textarea
          id="post-excerpt"
          rows={3}
          value={draft.excerpt}
          onChange={(event) => setDraft({ ...draft, excerpt: event.target.value })}
        />
      </Field>
    </div>
  );
};
