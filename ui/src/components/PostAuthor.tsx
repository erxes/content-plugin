import { contactQueries, memberQueries } from '@erxes/core-contract/client';
import { ContactLink, MemberInline } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';
import type { Outputs } from '~/lib/types.ts';

type Post = Pick<Outputs['posts']['get']['post'], 'authorKind' | 'authorId'>;

/**
 * Who wrote a post: a member's avatar and name, a customer as a chip that opens
 * core's panel beside the page, or the website itself.
 */
export const PostAuthor = ({ post: { authorKind, authorId } }: { post: Post }) => {
  const t = useT();

  if (authorKind === 'member' && authorId) {
    return <MemberInline memberId={authorId} members={memberQueries} />;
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

  return <span className="truncate">{t(authorKind === 'customer' ? 'Customer' : 'Website')}</span>;
};
