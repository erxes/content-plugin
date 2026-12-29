import { contactQueries, memberQueries } from '@erxes/core-contract/client';
import { ContactLink, MemberLink } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';
import type { CommentRow } from './useComments.ts';

type Author = Pick<CommentRow, 'authorKind' | 'authorId' | 'authorName' | 'authorEmail'>;

/** Who wrote a comment: a member or a customer as a chip that opens them, else the name given. */
export const CommentAuthor = ({ comment }: { comment: Author }) => {
  const t = useT();
  const { authorKind, authorId, authorName, authorEmail } = comment;

  if (authorKind === 'member' && authorId) {
    return <MemberLink memberId={authorId} members={memberQueries} />;
  }

  if (authorKind === 'customer' && authorId) {
    return (
      <ContactLink
        contentType="core:customer"
        contentId={authorId}
        contacts={contactQueries}
        placeholder={authorName || t('Customer')}
      />
    );
  }

  const name = authorName || t('Deleted customer');

  return (
    <span className="truncate" title={authorEmail || undefined}>
      {name}
      {authorEmail && <span className="text-muted-foreground"> · {authorEmail}</span>}
    </span>
  );
};
