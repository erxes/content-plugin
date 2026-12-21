import { memberQueries } from '@erxes/core-contract/client';
import { IconArrowBackUp, IconCheck, IconSend, IconX } from '@tabler/icons-react';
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
import { useWatch } from 'react-hook-form';
import { ChoiceSelect } from '~/components/ChoiceSelect.tsx';
import { FormCard } from '~/components/FormPage.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useAccess } from '~/lib/access.tsx';
import { ChoiceField } from '~/components/FormFields.tsx';
import { ANY_EDITOR, type Post, type PostDraft } from '~/lib/posts.ts';
import { useTerms } from '~/lib/terms.ts';
import { StageBadge } from './StageBadge.tsx';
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

/**
 * What each side can do with a waiting post: an editor accepts or sends it back, its writer takes
 * it back. An owner steps in for an editor who is away: sends it back or takes it back.
 */
const WaitingActions = ({ post }: { post: Post }) => {
  const t = useT();
  const { can, isOwner } = useAccess();
  const meId = useMeId(memberQueries);
  const { withdraw } = useReviewActions();

  const mine = post.reviewRequestedBy === meId;
  const forMe = !post.reviewerId || post.reviewerId === meId;
  const steppingIn = isOwner && !mine && !forMe;

  return (
    <>
      {(can('post.approve') || isOwner) && !mine && (forMe || steppingIn) && (
        <>
          {!post.reviewAcceptedAt && <Accept post={post} />}
          <p className="text-sm text-muted-foreground">
            {t('To publish it, set the status to Published and save. Or send it back:')}
          </p>
          <SendBack post={post} />
        </>
      )}
      {((mine && !post.reviewAcceptedAt) || steppingIn) && (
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
    </>
  );
};

/** A post waiting for an editor: who asked and when, and what each side can do. */
const Waiting = ({ post, requestedAt }: { post: Post; requestedAt: Date }) => {
  const description = useWaitingText(post, requestedAt);

  return (
    <FormCard title="Waiting for review" description={description}>
      <WaitingActions post={post} />
    </FormCard>
  );
};

/** A writer sends a draft to the editor picked, or to every editor, from quick edit. */
const SendForReview = ({ post }: { post: Post }) => {
  const t = useT();
  const { types } = useTerms(post.websiteId);
  const type = types.find((item) => item.id === post.type)?.code ?? 'post';
  const editors = useEditors(post.websiteId, type);
  const { request } = useReviewActions();
  const [reviewerId, setReviewerId] = useState(ANY_EDITOR);

  return (
    <div className="space-y-2">
      <ChoiceSelect
        label="Editor"
        value={reviewerId}
        choices={[{ value: ANY_EDITOR, label: 'Any editor' }, ...editors]}
        onChange={setReviewerId}
      />
      <Button
        type="button"
        size="sm"
        disabled={request.isPending}
        onClick={() =>
          request.mutate({
            id: post.id,
            reviewerId: reviewerId === ANY_EDITOR ? undefined : reviewerId,
          })
        }
      >
        {request.isPending ? <Spinner size="sm" /> : <IconSend />}
        {t('Send for review')}
      </Button>
    </div>
  );
};

/**
 * A draft's review in quick edit, as the editor's Review card has it: its stage and editor, then
 * Send for review for a writer, or Accept, Send back and Take back once it waits.
 */
export const QuickReview = ({ post }: { post: Post }) => {
  const { can } = useAccess();

  if (post.status !== 'draft') return null;

  if (post.reviewRequestedAt) {
    return (
      <div className="space-y-2">
        <StageBadge stage={post.stage} reviewerId={post.reviewerId} />
        <WaitingActions post={post} />
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <StageBadge stage={post.stage} />
      {can('post.approve') ? null : <SendForReview post={post} />}
    </div>
  );
};

/**
 * A draft its writer may send for review: the editor it goes to, and an editor's note if one sent
 * it back. Send for review is in the header.
 */
const ToSend = ({ websiteId, note }: { websiteId: string; note: string }) => {
  const t = useT();
  const type = useWatch<PostDraft, 'type'>({ name: 'type' });
  const editors = useEditors(websiteId, type);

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
