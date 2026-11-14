import { Button, Dialog } from 'erxes-ui';
import type { ReactNode } from 'react';
import { useT } from '../lib/i18n.ts';

/** A dialog holding one form, with Cancel and Save. */
export const FormDialog = ({
  title,
  description,
  busy,
  onSubmit,
  onClose,
  children,
  wide,
}: {
  title: string;
  description?: string;
  busy?: boolean;
  onSubmit: () => void;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) => {
  const t = useT();

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Content className={wide ? 'max-w-2xl' : 'max-w-md'}>
        <form action={onSubmit} className="flex flex-col gap-4">
          <Dialog.Header>
            <Dialog.Title>{t(title)}</Dialog.Title>
            {description && <Dialog.Description>{t(description)}</Dialog.Description>}
          </Dialog.Header>
          <div className="flex max-h-[60vh] flex-col gap-4 overflow-auto">{children}</div>
          <Dialog.Footer>
            <Button type="button" variant="outline" onClick={onClose}>
              {t('Cancel')}
            </Button>
            <Button type="submit" disabled={busy}>
              {t('Save')}
            </Button>
          </Dialog.Footer>
        </form>
      </Dialog.Content>
    </Dialog>
  );
};
