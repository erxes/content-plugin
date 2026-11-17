import { useQuery } from '@tanstack/react-query';
import { Skeleton, type TRelationTabProps, useFormat, useOpenRecord } from 'erxes-ui';
import { Muted } from '~/components/Panel.tsx';
import { StatusBadge } from '~/components/StatusBadge.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useAccess } from '~/lib/access.tsx';
import { POST_TYPE } from '~/lib/records.ts';
import { orpc } from '~/orpc.ts';

/** The latest posts the tab shows; each website's posts page has the rest. */
const LIMIT = 30;

/**
 * "Posts" on a customer in core's side panel: what they wrote on the websites. A post opens on
 * top in the same panel, and Back returns to the customer.
 */
export const PostsTab = ({ customerIds }: TRelationTabProps) => {
  const t = useT();
  const format = useFormat();
  const { open } = useOpenRecord();
  const { can, loading } = useAccess();
  const allowed = can('post.view') && can('post.all_authors');
  const [customerId] = customerIds;

  const posts = useQuery({
    ...orpc.posts.ofCustomer.queryOptions({
      input: { customerId: customerId ?? '', perPage: LIMIT },
    }),
    enabled: allowed && Boolean(customerId),
  });

  if (!loading && !allowed)
    return <Muted inset text="You don't have access to customers' posts." />;

  if (!customerId) return <Muted inset text="None yet" />;

  if (loading || posts.isPending) return <Skeleton className="m-3 h-8" />;

  if (posts.error) {
    return (
      <p role="alert" className="p-3 text-xs text-destructive">
        {posts.error.message}
      </p>
    );
  }

  if (!posts.data.posts.length) return <Muted inset text="None yet" />;

  return (
    <ul className="flex flex-col p-1">
      {posts.data.posts.map((post) => (
        <li key={post.id}>
          <button
            type="button"
            onClick={() => open({ contentType: POST_TYPE, contentId: post.id })}
            className="flex w-full flex-col gap-0.5 rounded-sm px-2 py-1.5 text-left text-xs hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate font-medium">{post.title || t('Untitled')}</span>
              <StatusBadge status={post.status} className="ml-auto flex-none" />
            </span>
            <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
              <span className="truncate">{post.websiteName}</span>
              <span className="ml-auto flex-none">
                {format.dateTime(post.publishedAt ?? post.createdAt)}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
};
