import { memberQueries } from '@erxes/core-contract/client';
import { IconLock } from '@tabler/icons-react';
import { memberName, useMeId, useMembersById } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';

/** Another member editing a post or page now, beside its title in a list, as WordPress shows it. */
export const EditingBy = ({ userId }: { userId: string | null }) => {
  const t = useT();
  const meId = useMeId(memberQueries);
  const editor = useMembersById([userId], memberQueries).get(userId ?? '');

  if (!userId || userId === meId) return null;

  return (
    <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
      <IconLock className="size-3" />
      {t('{{name}} is editing', { name: editor ? memberName(editor) : t('Another member') })}
    </span>
  );
};
