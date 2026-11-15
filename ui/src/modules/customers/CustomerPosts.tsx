import { useQuery } from '@tanstack/react-query';
import { Skeleton, type TRecordSectionProps } from 'erxes-ui';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '~/components/StatusBadge.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useAccess } from '~/lib/access.tsx';
import { dateTime } from '~/lib/format.ts';
import { websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';
import { addContentStyles } from '~/pluginStyles.ts';

addContentStyles();

/** The latest posts the section shows; each website's posts page has the rest. */
const LIMIT = 10;

const Note = ({ children }: { children: ReactNode }) => (
  <p className="px-2 py-1 text-xs text-muted-foreground">{children}</p>
);

/** "Posts" on a customer in core's panel: what they wrote on the websites, each opening in the editor. */
export const CustomerPosts = ({ contentId }: TRecordSectionProps) => {
  const t = useT();
  const { can, loading } = useAccess();
  const allowed = can('post.view') && can('post.all_authors');

  const posts = useQuery({
    ...orpc.posts.ofCustomer.queryOptions({ input: { customerId: contentId, perPage: LIMIT } }),
    enabled: allowed,
  });

  if (!loading && !allowed) return <Note>{t("You don't have access to customers' posts.")}</Note>;

  if (loading || posts.isPending) return <Skeleton className="mx-2 h-8" />;

  if (posts.error) return <Note>{posts.error.message}</Note>;

  if (!posts.data.posts.length) return <Note>{t('None yet')}</Note>;

  return (
    <ul className="flex flex-col">
      {posts.data.posts.map((post) => (
        <li key={post.id}>
          <Link
            to={websitePath(post.websiteId, `posts/detail/${post.id}`)}
            className="flex flex-col gap-0.5 rounded-sm px-2 py-1.5 text-xs hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate font-medium">{post.title || t('Untitled')}</span>
              <StatusBadge status={post.status} className="ml-auto flex-none" />
            </span>
            <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
              <span className="truncate">{post.websiteName}</span>
              <span className="ml-auto flex-none">
                {dateTime(post.publishedAt ?? post.createdAt)}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
};
