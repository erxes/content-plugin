import { memberQueries } from '@erxes/core-contract/client';
import { useQuery } from '@tanstack/react-query';
import { Form, SelectMember, useFormat } from 'erxes-ui';
import { useWatch } from 'react-hook-form';
import { useWebsiteId } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import {
  ChoiceField,
  DateTimeField,
  FormField,
  FormValue,
  SwitchField,
} from '~/components/FormFields.tsx';
import { FormCard } from '~/components/FormPage.tsx';
import { PostAuthor } from '~/components/PostAuthor.tsx';
import { StatusBadge } from '~/components/StatusBadge.tsx';
import { useAccess } from '~/lib/access.tsx';
import { humanize } from '~/lib/format.ts';
import { useT } from '~/i18n/i18n.ts';
import { type Post, POST_STATUSES, type PostDraft } from '~/lib/posts.ts';

const STATUS_CHOICES = POST_STATUSES.map((value) => ({ value, label: humanize(value) }));

/**
 * Who wrote it. A member who works on everyone's posts credits it to any team member, a post with
 * no member author included; others, and a customer's post, show the author as it is.
 */
const AuthorField = ({ post }: { post?: Post }) => {
  const t = useT();
  const { can } = useAccess();
  const byCustomer = post?.authorKind === 'customer' && Boolean(post.authorId);

  if (!can('post.all_authors') || byCustomer) {
    return post ? (
      <FormValue label="Author">
        <PostAuthor post={post} />
      </FormValue>
    ) : null;
  }

  return (
    <FormField
      name="authorId"
      label="Author"
      hint="A post goes live only with an author."
      render={(field) => (
        <Form.Control>
          <SelectMember.Field
            value={typeof field.value === 'string' && field.value ? field.value : null}
            onValueChange={(id) => field.onChange(id ?? '')}
            members={memberQueries}
            placeholder={post?.authorName ?? t('Choose an author')}
          />
        </Form.Control>
      )}
    />
  );
};

/** A writer who publishes without approving: live now, or a draft to finish or send for review. */
const WRITER_CHOICES = STATUS_CHOICES.filter(
  ({ value }) => value === 'published' || value === 'draft',
);

/**
 * The status, picked by members who approve; writers who publish pick it for a new post or a
 * draft; others see it, or what saving a new post does.
 */
const StatusField = ({ post }: { post?: Post }) => {
  const t = useT();
  const { can } = useAccess();

  if (can('post.approve'))
    return <ChoiceField name="status" label="Status" choices={STATUS_CHOICES} />;

  if (can('post.publish') && (!post || post.status === 'draft'))
    return (
      <ChoiceField
        name="status"
        label="Status"
        choices={WRITER_CHOICES}
        hint="Keep it a draft to finish later or to send it to an editor for review."
      />
    );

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
      <AuthorField post={post} />
      <StatusField post={post} />
      {status === 'scheduled' && <DateTimeField name="scheduledAt" label="Publish at" />}
      <DateTimeField
        name="archiveAt"
        label="Archive at"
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
