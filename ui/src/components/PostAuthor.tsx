import { contactQueries, memberQueries } from '@erxes/core-contract/client';
import { ContactLink, MemberLink } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';
import type { Outputs } from '~/lib/types.ts';

type Post = Pick<Outputs['posts']['get']['post'], 'authorKind' | 'authorId' | 'authorName'>;

/**
 * Who wrote a post: a member or a customer as a chip that opens them in
 * core's panel beside the page, the name an imported post's author had on the
 * old site, or the website itself.
 */
export const PostAuthor = ({ post: { authorKind, authorId, authorName } }: { post: Post }) => {
  const t = useT();

  if (authorKind === 'member' && authorId) {
    return <MemberLink memberId={authorId} members={memberQueries} />;
  }

  if (authorKind === 'customer' && authorId) {
    return (
      <ContactLink
        contentType="core:customer"
        contentId={authorId}
        contacts={contactQueries}
        placeholder={t('Customer')}
      />
    );
  }

  if (authorName) return <span className="truncate">{authorName}</span>;

  return <span className="truncate">{t(authorKind === 'customer' ? 'Customer' : 'Website')}</span>;
};
