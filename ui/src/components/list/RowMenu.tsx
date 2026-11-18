import { type Icon, IconDots } from '@tabler/icons-react';
import { Button, Combobox, Command, DropdownMenu, Popover, RecordTable } from 'erxes-ui';
import { createContext, use, useState } from 'react';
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

/** A row's menu: what the row is called, for the button's name, and its actions. */
export interface Menu {
  name: string;
  actions: RowAction[];
}

/** Each row's menu by the row's place in the list's data; `ListTable` gives it from `rowMenu`. */
export const RowMenuContext = createContext<(index: number) => Menu | undefined>(() => undefined);

const MoreHead = () => <RecordTable.ColumnSelector />;

const MoreCell = ({ row }: { row: { index: number } }) => {
  const menu = use(RowMenuContext)(row.index);

  return menu ? <RowMenu {...menu} /> : null;
};

/**
 * The column holding each row's `RowMenu`, first as on core's lists; its head picks the columns.
 * The table renders a cell as a component, so the column is one object: built anew with each
 * render, an open menu would close whenever the list refreshed under it.
 */
export const MORE_COLUMN = { id: 'more', header: MoreHead, size: 33, cell: MoreCell };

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
