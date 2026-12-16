import { memberQueries } from '@erxes/core-contract/client';
import { IconArrowBackUp, IconCheck, IconX } from '@tabler/icons-react';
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
import { FormCard } from '~/components/FormPage.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useAccess } from '~/lib/access.tsx';
import { ChoiceField } from '~/components/FormFields.tsx';
import { ANY_EDITOR, type Post } from '~/lib/posts.ts';
import { useEditors, useReviewActions } from './useReviews.ts';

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

/** An editor takes on a post sent to them, or to every editor; it is then theirs alone. */
const Accept = ({ post }: { post: Post }) => {
  const t = useT();
  const { accept } = useReviewActions();

  return (
    <Button
      type="button"
      size="sm"
      disabled={accept.isPending}
      onClick={() => accept.mutate({ id: post.id })}
    >
      {accept.isPending ? <Spinner size="sm" /> : <IconCheck />}
      {t('Accept')}
    </Button>
  );
};

/** Who the post waits for, and since when, as its writer or an editor reads it. */
const useWaitingText = (post: Post, requestedAt: Date) => {
  const t = useT();
  const format = useFormat();
  const meId = useMeId(memberQueries);
  const people = useMembersById([post.reviewRequestedBy, post.reviewerId], memberQueries);

  const nameOf = (id: string | null) => {
    const member = people.get(id ?? '');

    return member ? memberName(member) : t('Another member');
  };

  const date = format.dateTime(requestedAt);

  if (post.reviewAcceptedAt) {
    return t('{{name}} took it on {{date}}.', {
      name: post.reviewerId === meId ? t('You') : nameOf(post.reviewerId),
      date: format.dateTime(new Date(post.reviewAcceptedAt)),
    });
  }

  if (post.reviewRequestedBy !== meId) {
    return t('{{name}} asked on {{date}} for it to be published.', {
      name: nameOf(post.reviewRequestedBy),
      date,
    });
  }

  return post.reviewerId
    ? t('You sent it to {{name}} on {{date}}.', { name: nameOf(post.reviewerId), date })
    : t('You asked an editor to publish it on {{date}}.', { date });
};

/** A post waiting for an editor: who asked and when, and what each side can do. */
const Waiting = ({ post, requestedAt }: { post: Post; requestedAt: Date }) => {
  const t = useT();
  const { can } = useAccess();
  const meId = useMeId(memberQueries);
  const { withdraw } = useReviewActions();
  const description = useWaitingText(post, requestedAt);

  const mine = post.reviewRequestedBy === meId;
  const forMe = !post.reviewerId || post.reviewerId === meId;

  return (
    <FormCard title="Waiting for review" description={description}>
      {can('post.approve') && !mine && forMe && (
        <>
          {!post.reviewAcceptedAt && <Accept post={post} />}
          <p className="text-sm text-muted-foreground">
            {t('To publish it, set the status to Published and save. Or send it back:')}
          </p>
          <SendBack post={post} />
        </>
      )}
      {mine && !post.reviewAcceptedAt && (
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

/**
 * A draft its writer may send for review: the editor it goes to, and an editor's note if one sent
 * it back. Send for review is in the header.
 */
const ToSend = ({ websiteId, note }: { websiteId: string; note: string }) => {
  const t = useT();
  const editors = useEditors(websiteId);

  return (
    <FormCard title="Review" description="Send for review goes to the editor picked here.">
      {note && (
        <div className="rounded-md border border-warning/40 bg-warning/10 p-3 text-sm">
          <p className="font-medium">{t('Sent back for changes')}</p>
          <p className="mt-1 whitespace-pre-wrap">{note}</p>
        </div>
      )}
      <ChoiceField
        name="reviewerId"
        label="Editor"
        choices={[{ value: ANY_EDITOR, label: 'Any editor' }, ...editors]}
      />
    </FormCard>
  );
};

/**
 * The post's editorial review, above Publishing: a writer sends the draft to the editors from the
 * header, and they publish it or send it back with a note.
 */
export const ReviewCard = ({ post, websiteId }: { post?: Post; websiteId: string }) => {
  const { can } = useAccess();

  if (post?.reviewRequestedAt) {
    return <Waiting post={post} requestedAt={new Date(post.reviewRequestedAt)} />;
  }

  if (post && post.status !== 'draft') return null;

  // An editor publishes it; only a writer sends it for review.
  if (can('post.approve')) return null;

  return <ToSend websiteId={websiteId} note={post?.reviewNote ?? ''} />;
};
