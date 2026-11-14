import { Button } from 'erxes-ui';
import { useT } from '../../lib/i18n.ts';

export const SaveFooter = ({ busy }: { busy: boolean }) => {
  const t = useT();

  return (
    <div className="flex justify-end border-t px-4 py-3">
      <Button type="submit" disabled={busy}>
        {t('Save')}
      </Button>
    </div>
  );
};
