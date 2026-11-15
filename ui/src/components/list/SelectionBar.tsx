import type { Icon } from '@tabler/icons-react';
import { Button, CommandBar, RecordTable, Separator } from 'erxes-ui';
import { Fragment } from 'react';
import { useT } from '../../lib/i18n.ts';

export interface BulkAction {
  /** English source text. */
  label: string;
  icon: Icon;
  /** Runs on the selected ids; the selection clears once it resolves. */
  run: (ids: string[]) => Promise<unknown>;
  destructive?: boolean;
}

/** Actions on the selected rows, at the bottom of the screen, as on core's lists. */
export const SelectionBar = ({ ids, actions }: { ids: string[]; actions: BulkAction[] }) => {
  const t = useT();
  const { table } = RecordTable.useRecordTable();

  if (!actions.length) return null;

  return (
    <CommandBar open={ids.length > 0}>
      <CommandBar.Bar>
        <CommandBar.Value onClose={() => table.resetRowSelection(true)}>
          {t('{{total}} selected', { total: ids.length })}
        </CommandBar.Value>
        {actions.map(({ label, icon: ActionIcon, run, destructive }) => (
          <Fragment key={label}>
            <Separator.Inline />
            <Button
              variant={destructive ? 'destructive' : 'secondary'}
              onClick={() => void run(ids).then(() => table.resetRowSelection(true))}
            >
              <ActionIcon />
              {t(label)}
            </Button>
          </Fragment>
        ))}
      </CommandBar.Bar>
    </CommandBar>
  );
};
