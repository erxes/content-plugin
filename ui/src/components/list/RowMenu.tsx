import type { Icon } from '@tabler/icons-react';
import { Combobox, Command, Popover, RecordTable } from 'erxes-ui';
import { useT } from '../../lib/i18n.ts';

export interface RowAction {
  /** English source text. */
  label: string;
  icon: Icon;
  onClick: () => void;
  destructive?: boolean;
}

/** The "…" column of a record table: the row's actions. */
export const RowMenu = ({ name, actions }: { name: string; actions: RowAction[] }) => {
  const t = useT();

  if (!actions.length) return null;

  return (
    <Popover>
      <Popover.Trigger
        render={
          <RecordTable.MoreButton
            className="size-full"
            aria-label={t('Actions for {{name}}', { name })}
          />
        }
      />
      <Combobox.Content>
        <Command shouldFilter={false}>
          <Command.List>
            {actions.map(({ label, icon: ActionIcon, onClick, destructive }) => (
              <Command.Item
                key={label}
                value={label}
                variant={destructive ? 'destructive' : 'default'}
                onSelect={onClick}
              >
                <ActionIcon />
                {t(label)}
              </Command.Item>
            ))}
          </Command.List>
        </Command>
      </Combobox.Content>
    </Popover>
  );
};

/** The column holding each row's `RowMenu`, first as on core's lists. */
export const moreColumn = <T extends { id: string }>(
  menu: (row: T) => { name: string; actions: RowAction[] },
) => ({
  id: 'more',
  header: '',
  size: 33,
  cell: ({ row }: { row: { original: T } }) => <RowMenu {...menu(row.original)} />,
});
