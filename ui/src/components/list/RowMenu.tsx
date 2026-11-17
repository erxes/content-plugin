import { type Icon, IconDots } from '@tabler/icons-react';
import { Button, Combobox, Command, DropdownMenu, Popover, RecordTable } from 'erxes-ui';
import { useState } from 'react';
import { useT } from '~/i18n/i18n.ts';

export interface RowAction {
  /** English source text. */
  label: string;
  icon: Icon;
  onClick: () => void;
  destructive?: boolean;
}

/** The "…" column of a record table: the row's actions. */
const RowMenu = ({ name, actions }: { name: string; actions: RowAction[] }) => {
  const t = useT();
  const [open, setOpen] = useState(false);

  if (!actions.length) return null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        render={
          <RecordTable.MoreButton
            className="size-full"
            aria-label={t('Actions for {{name}}', { name })}
          />
        }
      />
      <Combobox.Content aria-label={t('Actions for {{name}}', { name })}>
        <Command shouldFilter={false}>
          <Command.List>
            {actions.map(({ label, icon: ActionIcon, onClick, destructive }) => (
              <Command.Item
                key={label}
                value={label}
                variant={destructive ? 'destructive' : 'default'}
                onSelect={() => {
                  setOpen(false);
                  onClick();
                }}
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

/** The column holding each row's `RowMenu`, first as on core's lists; its head picks the columns. */
export const moreColumn = <T extends { id: string }>(
  menu: (row: T) => { name: string; actions: RowAction[] },
) => ({
  id: 'more',
  header: () => <RecordTable.ColumnSelector />,
  size: 33,
  cell: ({ row }: { row: { original: T } }) => <RowMenu {...menu(row.original)} />,
});

/**
 * Less frequent actions behind one "More" button: beside a page header's primary action, or
 * `ghost` in a record's header in core's side panel.
 */
export const MoreMenu = ({ actions, ghost = false }: { actions: RowAction[]; ghost?: boolean }) => {
  const t = useT();

  if (!actions.length) return null;

  return (
    <DropdownMenu>
      <DropdownMenu.Trigger
        render={<Button variant={ghost ? 'ghost' : 'outline'} size="icon" aria-label={t('More')} />}
      >
        <IconDots />
      </DropdownMenu.Trigger>
      <DropdownMenu.Content align="end">
        {actions.map(({ label, icon: ActionIcon, onClick, destructive }) => (
          <DropdownMenu.Item
            key={label}
            variant={destructive ? 'destructive' : 'default'}
            onClick={onClick}
          >
            <ActionIcon />
            {t(label)}
          </DropdownMenu.Item>
        ))}
      </DropdownMenu.Content>
    </DropdownMenu>
  );
};
