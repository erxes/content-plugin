import { memberQueries } from '@erxes/core-contract/client';
import { AlertDialog, memberName, useMembersById } from 'erxes-ui';
import { useNavigate } from 'react-router-dom';
import { useT } from '~/i18n/i18n.ts';
import { type Lockable, useEditLock } from './useEditLock.ts';

const TEXT = {
  post: {
    editing: '{{name}} is editing this post',
    tookOver: '{{name}} took over this post',
  },
  page: {
    editing: '{{name}} is editing this page',
    tookOver: '{{name}} took over this page',
  },
} as const;

/**
 * Holds a post or page while its editor is open. When another member is editing it, asks to take
 * over or go back; when another member takes it over, says so and sends the member back.
 */
export const EditLockDialog = ({
  objectType,
  objectId,
  backTo,
}: {
  objectType: Lockable;
  objectId: string;
  backTo: string;
}) => {
  const t = useT();
  const navigate = useNavigate();
  const { lock, takeOver } = useEditLock(objectType, objectId);
  const kept = lock && !lock.held ? lock : undefined;
  const editor = useMembersById([kept?.userId], memberQueries).get(kept?.userId ?? '');
  const name = editor ? memberName(editor) : t('Another member');
  const text = TEXT[objectType];
  const goBack = () => void navigate(backTo);

  return (
    <AlertDialog open={Boolean(kept)}>
      <AlertDialog.Content>
        <AlertDialog.Header>
          <AlertDialog.Title>
            {t(kept?.tookOver ? text.tookOver : text.editing, { name })}
          </AlertDialog.Title>
          <AlertDialog.Description>
            {kept?.tookOver
              ? t("They are editing it now, so your changes here can't be saved.")
              : t("If you take over, they can't save their changes.")}
          </AlertDialog.Description>
        </AlertDialog.Header>
        <AlertDialog.Footer>
          {kept?.tookOver ? (
            <AlertDialog.Action onClick={goBack}>{t('Go back')}</AlertDialog.Action>
          ) : (
            <>
              <AlertDialog.Cancel onClick={goBack}>{t('Go back')}</AlertDialog.Cancel>
              <AlertDialog.Action onClick={takeOver}>{t('Take over')}</AlertDialog.Action>
            </>
          )}
        </AlertDialog.Footer>
      </AlertDialog.Content>
    </AlertDialog>
  );
};
