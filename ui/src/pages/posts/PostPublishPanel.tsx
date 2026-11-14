import { Input, Switch } from 'erxes-ui';
import { ChoiceSelect } from '../../components/ChoiceSelect.tsx';
import { Field } from '../../components/Field.tsx';
import { PageSection } from '../../components/ContentPage.tsx';
import { useAccess } from '../../lib/access.tsx';
import { humanize } from '../../lib/format.ts';
import { useT } from '../../lib/i18n.ts';
import { POST_STATUSES } from '../../lib/posts.ts';
import type { PostForm } from './usePostForm.ts';

const STATUS_CHOICES = POST_STATUSES.map((value) => ({ value, label: humanize(value) }));

/** What happens to a new post when a member without approve saves it. */
const StatusNote = () => {
  const t = useT();
  const { can } = useAccess();

  return (
    <p className="text-sm text-muted-foreground">
      {can('post.publish')
        ? t('Published when you save it.')
        : t('Saved as a draft for an editor to publish.')}
    </p>
  );
};

/** Status, schedule, archive and featured. */
export const PostPublishPanel = ({ form }: { form: PostForm }) => {
  const t = useT();
  const { can } = useAccess();
  const { draft, setDraft, post } = form;

  return (
    <PageSection title={t('Publishing')}>
      <div className="flex flex-col gap-4 p-4">
        {can('post.approve') ? (
          <Field label="Status">
            <ChoiceSelect
              label="Status"
              value={draft.status}
              choices={STATUS_CHOICES}
              onChange={(status) => setDraft({ ...draft, status })}
            />
          </Field>
        ) : (
          !post && <StatusNote />
        )}
        {draft.status === 'scheduled' && (
          <Field id="post-scheduled" label="Publish at">
            <Input
              id="post-scheduled"
              type="datetime-local"
              value={draft.scheduledAt}
              onChange={(event) => setDraft({ ...draft, scheduledAt: event.target.value })}
            />
          </Field>
        )}
        <Field
          id="post-archive"
          label="Archive at"
          description="Optional: it leaves the site then."
        >
          <Input
            id="post-archive"
            type="datetime-local"
            value={draft.archiveAt}
            onChange={(event) => setDraft({ ...draft, archiveAt: event.target.value })}
          />
        </Field>
        <label className="flex items-center justify-between gap-3 text-sm font-medium">
          {t('Featured')}
          <Switch
            checked={draft.featured}
            onCheckedChange={(featured) => setDraft({ ...draft, featured })}
          />
        </label>
      </div>
    </PageSection>
  );
};
