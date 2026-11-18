import { useQuery } from '@tanstack/react-query';
import { useFormat } from 'erxes-ui';
import { useWatch } from 'react-hook-form';
import { useWebsiteId } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { ChoiceField, FormValue, SwitchField, TextInputField } from '~/components/FormFields.tsx';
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

/**
 * Whether the post goes to the customers who follow the website or its categories when it first
 * goes live, and how many that is; once sent, when it went.
 */
const NotifyField = ({ post }: { post?: Post }) => {
  const t = useT();
  const format = useFormat();
  const websiteId = useWebsiteId();
  const categoryIds = useWatch<PostDraft, 'categoryIds'>({ name: 'categoryIds' });

  const reach = useQuery(
    orpc.subscriptions.reach.queryOptions({ input: { websiteId, categoryIds } }),
  );

  if (post?.notifiedAt) {
    return (
      <FormValue label="Subscribers">
        <span className="text-muted-foreground">
          {t('Sent to subscribers on {{date}}', {
            date: format.dateTime(post.notifiedAt),
          })}
        </span>
      </FormValue>
    );
  }

  if (post?.publishedAt) return null;

  return (
    <SwitchField
      name="notifySubscribers"
      label="Send to subscribers"
      hint={
        reach.data
          ? t('{{total}} customers follow the website or these categories.', {
              total: reach.data.customers,
            })
          : 'When it goes live, to the inbox of customers who follow the website or its categories.'
      }
    />
  );
};

/** Author, status, schedule, archive, featured and subscribers. */
export const PostPublishPanel = ({ post }: { post?: Post }) => {
  const status = useWatch<PostDraft, 'status'>({ name: 'status' });

  return (
    <FormCard
      title="Publishing"
      description="Who wrote it, when it shows, whether it is featured and who hears of it."
    >
      {post && (
        <FormValue label="Author">
          <PostAuthor post={post} />
        </FormValue>
      )}
      <StatusField post={post} />
      {status === 'scheduled' && (
        <TextInputField name="scheduledAt" label="Publish at" type="datetime-local" />
      )}
      <TextInputField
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
      <NotifyField post={post} />
    </FormCard>
  );
};
