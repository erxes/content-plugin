import { IconHistory } from '@tabler/icons-react';
import { Button, useFormat } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';
import type { Autosave } from './useAutosave.ts';

/** Offers what the member typed on an earlier visit and never saved; nothing without any. */
export const UnsavedCopy = ({
  autosave,
  savedAt,
  onRestore,
}: {
  autosave: Autosave;
  /** When the record was last saved, by anyone. */
  savedAt?: Date;
  /** Puts the copy in the form. */
  onRestore: (data: Record<string, unknown>) => void;
}) => {
  const t = useT();
  const format = useFormat();
  const { found } = autosave;

  if (!found) return null;

  const older = savedAt !== undefined && savedAt > found.updatedAt;

  return (
    <output className="flex flex-col gap-3 rounded-lg border border-warning/40 bg-warning/10 p-4 sm:flex-row sm:items-center">
      <IconHistory className="hidden size-5 shrink-0 text-warning-text sm:block" aria-hidden />
      <span className="min-w-0 flex-1 text-sm">
        <span className="block font-medium">
          {t('You have changes from {{time}} that were not saved', {
            time: format.dateTime(found.updatedAt),
          })}
        </span>
        <span className="block text-muted-foreground">
          {t(
            older
              ? 'It was saved again after that: check the text before you save.'
              : 'Restore puts them back in the editor. Nothing changes until you save.',
          )}
        </span>
      </span>
      <span className="flex shrink-0 gap-2">
        <Button type="button" variant="ghost" onClick={autosave.discard}>
          {t('Discard changes')}
        </Button>
        <Button
          type="button"
          onClick={() => {
            autosave.restore();
            onRestore(found.data);
          }}
        >
          {t('Restore')}
        </Button>
      </span>
    </output>
  );
};

/** When the unsaved changes were last kept, in small beside the save buttons. */
export const KeptAt = ({ autosave }: { autosave: Autosave }) => {
  const t = useT();
  const format = useFormat();

  if (!autosave.keptAt) return null;

  return (
    <span className="text-xs text-muted-foreground tabular-nums">
      {t('Unsaved changes kept {{time}}', { time: format.time(autosave.keptAt) })}
    </span>
  );
};
