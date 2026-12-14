import type { Icon } from '@tabler/icons-react';
import { Button, CommandBar, RecordTable, Separator } from 'erxes-ui';
import { Fragment, type ReactNode } from 'react';
import { useT } from '~/i18n/i18n.ts';

export interface BulkAction {
  /** English source text. */
  label: string;
  icon: Icon;
  /** Runs on the selected ids; the selection clears once it resolves. */
  run: (ids: string[]) => Promise<unknown>;
  destructive?: boolean;
}

/**
 * Actions on the selected rows, at the bottom of the screen, as on core's lists. `children` are
 * pickers that change the rows as they pick (`BulkTermPicker`), shown before the actions. On a
 * phone they wrap within the screen's width: a wider bar widens the page and leaves itself below
 * the screen.
 */
export const SelectionBar = ({
  ids,
  actions,
  children,
}: {
  ids: string[];
  actions: BulkAction[];
  children?: ReactNode;
}) => {
  const t = useT();
  const { table } = RecordTable.useRecordTable();

  if (!actions.length && !children) return null;

  return (
    <CommandBar open={ids.length > 0}>
      <CommandBar.Bar className="max-w-screen flex-wrap justify-center">
        <CommandBar.Value onClose={() => table.resetRowSelection(true)}>
          {t('{{total}} selected', { total: ids.length })}
        </CommandBar.Value>
        {children}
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
