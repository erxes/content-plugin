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
 * Actions on what is selected, at the bottom of the screen, as on core's lists. `children` are
 * pickers that change the records as they pick (`BulkTermPicker`), shown before the actions. On a
 * phone they wrap within the screen's width: a wider bar widens the page and leaves itself below
 * the screen.
 */
export const ActionBar = ({
  ids,
  actions,
  onClear,
  children,
}: {
  ids: string[];
  actions: BulkAction[];
  onClear: () => void;
  children?: ReactNode;
}) => {
  const t = useT();

  if (!actions.length && !children) return null;

  return (
    <CommandBar open={ids.length > 0}>
      <CommandBar.Bar className="max-w-screen flex-wrap justify-center">
        <CommandBar.Value onClose={onClear}>
          {t('{{total}} selected', { total: ids.length })}
        </CommandBar.Value>
        {children}
        {actions.map(({ label, icon: ActionIcon, run, destructive }) => (
          <Fragment key={label}>
            <Separator.Inline />
            <Button
              variant={destructive ? 'destructive' : 'secondary'}
              onClick={() => void run(ids).then(onClear)}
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

/** `ActionBar` for the rows selected in the surrounding record table. */
export const SelectionBar = (props: {
  ids: string[];
  actions: BulkAction[];
  children?: ReactNode;
}) => {
  const { table } = RecordTable.useRecordTable();

  return <ActionBar {...props} onClear={() => table.resetRowSelection(true)} />;
};
