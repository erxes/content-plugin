import { useWatch } from 'react-hook-form';
import { ChoiceField, FormValue, SwitchField, TextField } from '~/components/FormFields.tsx';
import { FormCard } from '~/components/FormPage.tsx';
import { PostAuthor } from '~/components/PostAuthor.tsx';
import { StatusBadge } from '~/components/StatusBadge.tsx';
import { useAccess } from '~/lib/access.tsx';
import { humanize } from '~/lib/format.ts';
import { useT } from '~/i18n/i18n.ts';
import { type Post, POST_STATUSES, type PostDraft } from '~/lib/posts.ts';

const STATUS_CHOICES = POST_STATUSES.map((value) => ({ value, label: humanize(value) }));

/** The status, picked by members who approve; others see it, or what saving a new post does. */
const StatusField = ({ post }: { post?: Post }) => {
  const t = useT();
  const { can } = useAccess();

  if (can('post.approve'))
    return <ChoiceField name="status" label="Status" choices={STATUS_CHOICES} />;

  return (
    <FormValue label="Status">
      {post ? (
        <StatusBadge status={post.status} />
      ) : (
        <span className="text-muted-foreground">
          {can('post.publish')
            ? t('Published when you save it.')
            : t('Saved as a draft for an editor to publish.')}
        </span>
      )}
    </FormValue>
  );
};

/** Author, status, schedule, archive and featured. */
export const PostPublishPanel = ({ post }: { post?: Post }) => {
  const status = useWatch<PostDraft, 'status'>({ name: 'status' });

  return (
    <FormCard
      title="Publishing"
      description="Who wrote it, when it shows and whether it is featured."
    >
      {post && (
        <FormValue label="Author">
          <PostAuthor post={post} />
        </FormValue>
      )}
      <StatusField post={post} />
      {status === 'scheduled' && (
        <TextField name="scheduledAt" label="Publish at" type="datetime-local" />
      )}
      <TextField
        name="archiveAt"
        label="Archive at"
        type="datetime-local"
        hint="Optional: it leaves the site then."
      />
      <SwitchField
        name="featured"
        label="Featured"
        hint="Shown first where the site lists posts."
      />
    </FormCard>
  );
};
