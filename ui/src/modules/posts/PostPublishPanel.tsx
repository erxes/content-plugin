import {
  IconArchive,
  IconCalendarTime,
  IconCircleDashed,
  IconStar,
  IconUser,
} from '@tabler/icons-react';
import { Input, Switch } from 'erxes-ui';
import { ChoiceSelect } from '~/components/ChoiceSelect.tsx';
import { PageSection } from '~/components/ContentPage.tsx';
import { FormRow } from '~/components/FormSheet.tsx';
import { PostAuthor } from '~/components/PostAuthor.tsx';
import { StatusBadge } from '~/components/StatusBadge.tsx';
import { useAccess } from '~/lib/access.tsx';
import { humanize } from '~/lib/format.ts';
import { useT } from '~/i18n/i18n.ts';
import { type DraftProblems, POST_STATUSES } from '~/lib/posts.ts';
import type { PostForm } from './usePostForm.ts';

const STATUS_CHOICES = POST_STATUSES.map((value) => ({ value, label: humanize(value) }));

/** The status, picked by members who approve; others see it, or what saving a new post does. */
const StatusRow = ({ form }: { form: PostForm }) => {
  const t = useT();
  const { can } = useAccess();
  const { draft, setDraft, post } = form;

  if (can('post.approve')) {
    return (
      <FormRow label="Status" icon={IconCircleDashed}>
        <ChoiceSelect
          label="Status"
          value={draft.status}
          choices={STATUS_CHOICES}
          onChange={(status) => setDraft({ ...draft, status })}
        />
      </FormRow>
    );
  }

  return (
    <FormRow label="Status" icon={IconCircleDashed}>
      {post ? (
        <StatusBadge status={post.status} />
      ) : (
        <span className="text-muted-foreground">
          {can('post.publish')
            ? t('Published when you save it.')
            : t('Saved as a draft for an editor to publish.')}
        </span>
      )}
    </FormRow>
  );
};

/** Author, status, schedule, archive and featured. */
export const PostPublishPanel = ({
  form,
  problems,
}: {
  form: PostForm;
  problems: DraftProblems;
}) => {
  const t = useT();
  const { draft, setDraft } = form;

  return (
    <PageSection title={t('Publishing')}>
      {form.post && (
        <FormRow label="Author" icon={IconUser}>
          <PostAuthor post={form.post} />
        </FormRow>
      )}
      <StatusRow form={form} />
      {draft.status === 'scheduled' && (
        <FormRow
          id="post-scheduled"
          label="Publish at"
          icon={IconCalendarTime}
          required
          error={problems.scheduledAt}
        >
          <Input
            id="post-scheduled"
            type="datetime-local"
            value={draft.scheduledAt}
            onChange={(event) => setDraft({ ...draft, scheduledAt: event.target.value })}
          />
        </FormRow>
      )}
      <FormRow
        id="post-archive"
        label="Archive at"
        icon={IconArchive}
        error={problems.archiveAt}
        hint="Optional: it leaves the site then."
      >
        <Input
          id="post-archive"
          type="datetime-local"
          value={draft.archiveAt}
          onChange={(event) => setDraft({ ...draft, archiveAt: event.target.value })}
        />
      </FormRow>
      <FormRow id="post-featured" label="Featured" icon={IconStar}>
        <Switch
          id="post-featured"
          checked={draft.featured}
          onCheckedChange={(featured) => setDraft({ ...draft, featured })}
        />
      </FormRow>
    </PageSection>
  );
};
