import { IconArrowDown, IconArrowUp, IconPin, IconPinnedOff } from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Input, type TRecordSlotProps, RecordLink } from 'erxes-ui';
import { useState } from 'react';
import { Section } from '~/components/Panel.tsx';
import { EmptyState } from '~/components/States.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useAccess } from '~/lib/access.tsx';
import { move } from '~/lib/tree.ts';
import type { Outputs } from '~/lib/types.ts';
import { orpc } from '~/orpc.ts';
import { POST_TYPE } from '~/lib/records.ts';

type Pinned = Outputs['categoryPins']['get'][number];

/** How many posts a category keeps at its top; the API refuses more. */
const MAX_PINS = 20;

/** One post's row: its title, a link to it, then its buttons. */
const PostRow = ({
  post,
  place,
  children,
}: {
  post: { id: string; title: string };
  /** Its number among the pinned posts. */
  place?: number;
  children: React.ReactNode;
}) => {
  const t = useT();

  return (
    <li className="flex min-h-9 items-center gap-2">
      <RecordLink
        record={{ contentType: POST_TYPE, contentId: post.id }}
        look="row"
        className="-ml-2 w-auto flex-1"
      >
        {place && <span className="flex-none text-muted-foreground tabular-nums">{place}.</span>}
        <span className="truncate">{post.title || t('Untitled')}</span>
      </RecordLink>
      <span className="flex shrink-0 items-center">{children}</span>
    </li>
  );
};

/** The pinned posts in their order, each with buttons to move or unpin it. */
const PinnedList = ({
  pinned,
  readOnly,
  onChange,
}: {
  pinned: Pinned[];
  readOnly: boolean;
  onChange: (next: Pinned[]) => void;
}) => {
  const t = useT();

  if (!pinned.length) {
    return (
      <p className="py-2 text-sm text-muted-foreground">
        {t('No pinned posts: the newest come first.')}
      </p>
    );
  }

  return (
    <ol className="flex flex-col">
      {pinned.map((post, index) => (
        <PostRow key={post.id} post={post} place={index + 1}>
          {post.status === 'published' ? null : (
            <span className="mr-1 text-xs text-muted-foreground">{t('Not published')}</span>
          )}
          {readOnly ? null : (
            <>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('Move up')}
                disabled={index === 0}
                onClick={() => onChange(move(pinned, index, -1))}
              >
                <IconArrowUp />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('Move down')}
                disabled={index === pinned.length - 1}
                onClick={() => onChange(move(pinned, index, 1))}
              >
                <IconArrowDown />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('Unpin')}
                onClick={() => onChange(pinned.filter((p) => p.id !== post.id))}
              >
                <IconPinnedOff />
              </Button>
            </>
          )}
        </PostRow>
      ))}
    </ol>
  );
};

/** The category's other published posts, newest first, to pin. */
const Unpinned = ({
  websiteId,
  categoryId,
  pinned,
  full,
  onPin,
}: {
  websiteId: string;
  categoryId: string;
  pinned: Pinned[];
  full: boolean;
  onPin: (post: Pinned) => void;
}) => {
  const t = useT();
  const [search, setSearch] = useState('');

  const { data } = useQuery(
    orpc.posts.list.queryOptions({
      input: {
        websiteId,
        categoryIds: [categoryId],
        status: 'published',
        sortField: 'publishedAt',
        perPage: 30,
        search: search.trim() || undefined,
      },
    }),
  );

  const posts = (data?.posts ?? []).filter((post) => !pinned.some((p) => p.id === post.id));

  return (
    <div className="space-y-2">
      <Input
        placeholder={t('Search posts')}
        aria-label={t('Search posts')}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <ul className="flex flex-col">
        {posts.map((post) => (
          <PostRow key={post.id} post={post}>
            <Button variant="ghost" disabled={full} onClick={() => onPin(post)}>
              <IconPin />
              {t('Pin')}
            </Button>
          </PostRow>
        ))}
      </ul>
    </div>
  );
};

/**
 * The Order tab: posts pinned to the top of the category's list on the website, in order; the
 * rest follow newest first. Each change saves at once.
 */
export const CategoryOrder = ({ contentId }: TRecordSlotProps) => {
  const { can } = useAccess();
  const queryClient = useQueryClient();
  const category = useQuery(orpc.categories.get.queryOptions({ input: { id: contentId } }));
  const pins = useQuery(orpc.categoryPins.get.queryOptions({ input: { id: contentId } }));
  const readOnly = !can('post.approve');

  const pinsKey = orpc.categoryPins.get.queryKey({ input: { id: contentId } });

  const save = useMutation(
    orpc.categoryPins.set.mutationOptions({
      onSuccess: (saved) => queryClient.setQueryData(pinsKey, saved),
      onError: () => void queryClient.invalidateQueries({ queryKey: pinsKey }),
    }),
  );

  const websiteId = category.data?.category.websiteId;

  if (pins.error) return <EmptyState icon={IconPin} title={pins.error.message} />;

  if (!websiteId || !pins.data) return null;

  const pinned = pins.data;

  /** Shows the new order at once and saves it; a refused save puts the saved one back. */
  const change = (next: Pinned[]) => {
    queryClient.setQueryData(pinsKey, next);
    save.mutate({ id: contentId, postIds: next.map((p) => p.id) });
  };

  return (
    <>
      <Section title="Pinned to the top">
        <PinnedList pinned={pinned} readOnly={readOnly} onChange={change} />
      </Section>
      {readOnly ? null : (
        <Section title="Latest posts">
          <Unpinned
            websiteId={websiteId}
            categoryId={contentId}
            pinned={pinned}
            full={pinned.length >= MAX_PINS}
            onPin={(post) => change([...pinned, post])}
          />
        </Section>
      )}
      {save.error ? (
        <p role="alert" className="px-4 pt-4 text-sm text-destructive-text">
          {save.error.message}
        </p>
      ) : null}
    </>
  );
};
