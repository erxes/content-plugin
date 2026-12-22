import { IconSend } from '@tabler/icons-react';
import { Button, Form, Popover, Spinner, Switch, ToggleGroup, useFormat } from 'erxes-ui';
import { useState } from 'react';
import { type UseFormReturn, useFormContext, useFormState, useWatch } from 'react-hook-form';
import { DateTimeField } from '~/components/FormFields.tsx';
import { StatusBadge } from '~/components/StatusBadge.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useAccess } from '~/lib/access.tsx';
import type { Post, PostDraft } from '~/lib/posts.ts';
import { useNewsroom } from '~/lib/website.ts';

type Status = PostDraft['status'];

/** Each status as the toggle names it, and what the save button does with it (English source text). */
const STATUS_TEXT: Record<Status, { choice: string; save: string }> = {
  published: { choice: 'Published', save: 'Publish' },
  draft: { choice: 'Draft', save: 'Save draft' },
  scheduled: { choice: 'Scheduled', save: 'Schedule post' },
  archived: { choice: 'Archived', save: 'Save' },
};

/**
 * The statuses the member picks from: every one for an editor who approves (archived only for a
 * post already there, since the list archives), live or draft for a writer who publishes a post
 * not yet live, and none for others, who see the post's status.
 */
export const useStatusChoices = (post?: Post): Status[] => {
  const { can } = useAccess();

  if (can('post.approve')) {
    return post?.status === 'archived'
      ? ['published', 'draft', 'scheduled', 'archived']
      : ['published', 'draft', 'scheduled'];
  }

  return can('post.publish') && (!post || post.status === 'draft') ? ['published', 'draft'] : [];
};

const StatusToggle = ({ choices }: { choices: Status[] }) => {
  const t = useT();
  const { setValue } = useFormContext<PostDraft>();
  const status = useWatch<PostDraft, 'status'>({ name: 'status' });

  return (
    <ToggleGroup
      aria-label={t('Status')}
      variant="outline"
      value={[status]}
      onValueChange={([next]) => {
        if (next) setValue('status', next, { shouldDirty: true });
      }}
    >
      {choices.map((choice) => (
        <ToggleGroup.Item key={choice} value={choice}>
          {t(STATUS_TEXT[choice].choice)}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup>
  );
};

/**
 * Auto archive: on, the post is archived at the date in its popover and leaves the site, like an
 * offer that ends; off clears the date.
 */
const AutoArchive = () => {
  const t = useT();
  const format = useFormat();
  const { setValue } = useFormContext<PostDraft>();
  const archiveAt = useWatch<PostDraft, 'archiveAt'>({ name: 'archiveAt' });
  const { errors } = useFormState<PostDraft>({ name: 'archiveAt' });
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open || Boolean(errors.archiveAt)} onOpenChange={setOpen}>
      <div className="flex items-center gap-2">
        <Switch
          aria-label={t('Auto archive')}
          checked={open || archiveAt !== ''}
          onCheckedChange={(on) => {
            if (!on) setValue('archiveAt', '', { shouldDirty: true });

            setOpen(on);
          }}
        />
        <Popover.Trigger
          render={<Button type="button" variant={errors.archiveAt ? 'destructive' : 'ghost'} />}
        >
          {archiveAt
            ? t('Archive {{date}}', { date: format.dateTime(new Date(archiveAt)) })
            : t('Auto archive')}
        </Popover.Trigger>
      </div>
      <Popover.Content align="end" className="w-80">
        <DateTimeField
          name="archiveAt"
          label="Archive at"
          hint="The post is archived then and leaves the site, like an offer that ends."
        />
      </Popover.Content>
    </Popover>
  );
};

/** When it goes live: the publish date of a published post (empty: now), or a scheduled one's time. */
const LiveDate = ({ status }: { status: Status }) => (
  <div className="w-80">
    {status === 'published' ? (
      <DateTimeField name="publishedAt" label="Publish date" placeholder="Now" hideLabel />
    ) : (
      <DateTimeField name="scheduledAt" label="Publish at" placeholder="Publish at" hideLabel />
    )}
  </div>
);

/**
 * The post editor's header, as the old content plugin had it: when it goes live, auto archive, the
 * status, and the button that saves it as that status. A member who doesn't approve also sends a
 * draft for review.
 */
export const PostActionBar = ({
  form,
  formId,
  saving,
  post,
  onReview,
}: {
  form: UseFormReturn<PostDraft>;
  /** The editor's `<form>`, which the save button submits. */
  formId: string;
  saving: boolean;
  post?: Post;
  /** Saves the post as a draft and asks the editors to review it. */
  onReview: () => void;
}) => {
  const t = useT();
  const { can } = useAccess();
  const choices = useStatusChoices(post);
  const status = useWatch({ control: form.control, name: 'status' });
  const { isDirty } = useFormState({ control: form.control });
  const goesLive = choices.length > 0 && (status === 'published' || status === 'scheduled');

  // A company's website has no review step: a writer who doesn't publish saves drafts.
  const asksReview =
    useNewsroom() &&
    !can('post.approve') &&
    (!post || (post.status === 'draft' && !post.reviewRequestedAt));

  const update = status === 'published' && post?.status === 'published';

  return (
    <Form {...form}>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {goesLive && <LiveDate key={status} status={status} />}
        {goesLive && <AutoArchive />}
        {choices.length > 0 ? (
          <StatusToggle choices={choices} />
        ) : (
          post && <StatusBadge status={post.status} />
        )}
        <Button type="button" variant="ghost" disabled={!isDirty} onClick={() => form.reset()}>
          {t('Discard')}
        </Button>
        {asksReview && (
          <Button
            type="button"
            variant={choices.length > 0 ? 'outline' : 'default'}
            disabled={saving}
            onClick={onReview}
          >
            <IconSend />
            {t('Send for review')}
          </Button>
        )}
        <Button
          type="submit"
          form={formId}
          variant={asksReview && choices.length === 0 ? 'outline' : 'default'}
          disabled={saving || !isDirty}
        >
          {saving && <Spinner size="sm" />}
          {t(update ? 'Update' : STATUS_TEXT[status].save)}
        </Button>
      </div>
    </Form>
  );
};
