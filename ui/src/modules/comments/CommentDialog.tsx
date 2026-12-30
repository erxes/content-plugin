import { IconMessageReply } from '@tabler/icons-react';
import { Button, Dialog, Spinner, Textarea, useFormat } from 'erxes-ui';
import { useState } from 'react';
import { StatusBadge } from '~/components/StatusBadge.tsx';
import { useT } from '~/i18n/i18n.ts';
import { CommentAuthor } from './CommentAuthor.tsx';
import type { CommentRow, useCommentActions } from './useComments.ts';

/** One comment in full, with what a moderator does about it: approve it, call it spam, answer it. */
export const CommentDialog = ({
  comment,
  actions,
  onClose,
}: {
  comment: CommentRow;
  actions: ReturnType<typeof useCommentActions>;
  onClose: () => void;
}) => {
  const t = useT();
  const format = useFormat();
  const [answer, setAnswer] = useState('');
  const { reply } = actions;

  const move = (status: CommentRow['status']) =>
    void actions.setStatus([comment.id], status).then(onClose);

  const send = () =>
    reply.mutate({ id: comment.id, content: answer.trim() }, { onSuccess: onClose });

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <Dialog.Content className="max-w-xl">
        <Dialog.Header>
          <Dialog.Title>{t('Comment')}</Dialog.Title>
          <Dialog.Description>
            {t('On “{{title}}”', { title: comment.postTitle })}
          </Dialog.Description>
        </Dialog.Header>
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <CommentAuthor comment={comment} />
            <span className="text-muted-foreground">{format.dateTime(comment.createdAt)}</span>
            <StatusBadge status={comment.status} />
          </div>
          <p className="max-h-80 overflow-y-auto rounded-md border bg-muted/40 p-3 text-sm wrap-break-word whitespace-pre-wrap">
            {comment.content}
          </p>
          <Textarea
            aria-label={t('Reply')}
            placeholder={t('Write a reply. Sending it approves the comment.')}
            rows={3}
            maxLength={5000}
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
          />
        </div>
        <Dialog.Footer>
          {comment.status !== 'spam' && (
            <Button type="button" variant="ghost" onClick={() => move('spam')}>
              {t('Mark as spam')}
            </Button>
          )}
          {comment.status !== 'approved' && (
            <Button type="button" variant="outline" onClick={() => move('approved')}>
              {t('Approve')}
            </Button>
          )}
          <Button type="button" disabled={!answer.trim() || reply.isPending} onClick={send}>
            {reply.isPending ? <Spinner size="sm" /> : <IconMessageReply />}
            {t('Reply')}
          </Button>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog>
  );
};
