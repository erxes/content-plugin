import { memberQueries } from '@erxes/core-contract/client';
import { IconArrowBackUp, IconSend, IconX } from '@tabler/icons-react';
import {
  Button,
  memberName,
  Spinner,
  Textarea,
  useFormat,
  useMeId,
  useMembersById,
} from 'erxes-ui';
import { useState } from 'react';
import { useFormState } from 'react-hook-form';
import { FormCard } from '~/components/FormPage.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useAccess } from '~/lib/access.tsx';
import type { Post } from '~/lib/posts.ts';
import { useReviewActions } from './useReviews.ts';

/** An editor's way to send a waiting post back: what to change, then Send back. */
const SendBack = ({ post }: { post: Post }) => {
  const t = useT();
  const [note, setNote] = useState('');
  const { sendBack } = useReviewActions();

  return (
    <div className="space-y-2">
      <Textarea
        aria-label={t('What to change')}
        placeholder={t('What to change')}
        rows={3}
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={!note.trim() || sendBack.isPending}
        onClick={() => sendBack.mutate({ id: post.id, note })}
      >
        {sendBack.isPending ? <Spinner size="sm" /> : <IconArrowBackUp />}
        {t('Send back')}
      </Button>
    </div>
  );
};

/** A post waiting for an editor: who asked and when, and what each side can do. */
const Waiting = ({ post, requestedAt }: { post: Post; requestedAt: Date }) => {
  const t = useT();
  const format = useFormat();
  const { can } = useAccess();
  const meId = useMeId(memberQueries);
  const { withdraw } = useReviewActions();

  const requester = useMembersById([post.reviewRequestedBy], memberQueries).get(
    post.reviewRequestedBy ?? '',
  );

  const mine = post.reviewRequestedBy === meId;

  return (
    <FormCard
      title="Waiting for review"
      description={
        mine
          ? t('You asked an editor to publish it on {{date}}.', {
              date: format.dateTime(requestedAt),
            })
          : t('{{name}} asked on {{date}} for it to be published.', {
              name: requester ? memberName(requester) : t('Another member'),
              date: format.dateTime(requestedAt),
            })
      }
    >
      {can('post.approve') && !mine && (
        <>
          <p className="text-sm text-muted-foreground">
            {t('To publish it, set the status to Published and save. Or send it back:')}
          </p>
          <SendBack post={post} />
        </>
      )}
      {mine && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={withdraw.isPending}
          onClick={() => withdraw.mutate({ id: post.id })}
        >
          {withdraw.isPending ? <Spinner size="sm" /> : <IconX />}
          {t('Take back the request')}
        </Button>
      )}
    </FormCard>
  );
};

/** A draft its writer can send to the editors, with the note of the last editor who sent it back. */
const Draft = ({ post }: { post: Post }) => {
  const t = useT();
  const { can } = useAccess();
  const { isDirty } = useFormState();
  const { request } = useReviewActions();
  const canAsk = !can('post.approve');

  if (!canAsk && !post.reviewNote) return null;

  return (
    <FormCard
      title="Review"
      description={
        canAsk ? 'An editor checks the draft and publishes it, or sends it back.' : undefined
      }
    >
      {post.reviewNote && (
        <div className="rounded-md border border-warning/40 bg-warning/10 p-3 text-sm">
          <p className="font-medium">{t('Sent back for changes')}</p>
          <p className="mt-1 whitespace-pre-wrap">{post.reviewNote}</p>
        </div>
      )}
      {canAsk && (
        <div className="space-y-1">
          <Button
            type="button"
            size="sm"
            disabled={isDirty || request.isPending}
            onClick={() => request.mutate({ id: post.id })}
          >
            {request.isPending ? <Spinner size="sm" /> : <IconSend />}
            {t('Send for review')}
          </Button>
          {isDirty && (
            <p className="text-xs text-muted-foreground">{t('Save your changes first.')}</p>
          )}
        </div>
      )}
    </FormCard>
  );
};

/**
 * The post's editorial review, above Publishing: a writer sends the draft to the editors, who
 * publish it or send it back with a note.
 */
export const ReviewCard = ({ post }: { post: Post }) => {
  if (post.reviewRequestedAt) {
    return <Waiting post={post} requestedAt={new Date(post.reviewRequestedAt)} />;
  }

  return post.status === 'draft' ? <Draft post={post} /> : null;
};
