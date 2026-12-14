import { memberQueries } from '@erxes/core-contract/client';
import { useQuery } from '@tanstack/react-query';
import { Form, SelectMember, useFormat } from 'erxes-ui';
import { useWatch } from 'react-hook-form';
import { useWebsiteId } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { FormField, FormValue, SwitchField } from '~/components/FormFields.tsx';
import { FormCard } from '~/components/FormPage.tsx';
import { PostAuthor } from '~/components/PostAuthor.tsx';
import { useAccess } from '~/lib/access.tsx';
import { useT } from '~/i18n/i18n.ts';
import type { Post, PostDraft } from '~/lib/posts.ts';

/**
 * Who wrote it. A member who works on everyone's posts credits it to any team member, or to no one
 * for a post without a byline; others, and a customer's post, show the author as it is.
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
      hint="No author publishes it without a byline."
      render={(field) => (
        <Form.Control>
          <SelectMember.Field
            value={typeof field.value === 'string' && field.value ? field.value : null}
            onValueChange={(id) => field.onChange(id ?? '')}
            members={memberQueries}
            noneLabel={t('No author')}
            placeholder={post?.authorName ?? t('No author')}
          />
        </Form.Control>
      )}
    />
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

/** Author, featured and subscribers; the status and its dates are in the header. */
export const PostPublishPanel = ({ post }: { post?: Post }) => (
  <FormCard
    title="Publishing"
    description="Who wrote it, whether it is featured and who hears of it."
  >
    <AuthorField post={post} />
    <SwitchField
      name="featured"
      label="Featured"
      hint="Websites can list featured posts on their own, such as in a top block."
    />
    <NotifyField post={post} />
  </FormCard>
);
