import { IconDots } from '@tabler/icons-react';
import { Button, DropdownMenu } from 'erxes-ui';
import type { ElementType, ReactNode } from 'react';
import { useT } from '../lib/i18n.ts';

export interface RowAction {
  label: string;
  icon: ElementType;
  onClick: () => void;
  destructive?: boolean;
}

/** Keeps a press inside a clickable row from opening the row. */
export const StopRowClick = ({ children }: { children: ReactNode }) => (
  <div
    role="presentation"
    onClick={(event) => event.stopPropagation()}
    onKeyDown={(event) => event.stopPropagation()}
  >
    {children}
  </div>
);

/** The "…" menu at the start of a list row. */
export const RowMenu = ({ name, actions }: { name: string; actions: RowAction[] }) => {
  const t = useT();

  return (
    <StopRowClick>
      <DropdownMenu>
        <DropdownMenu.Trigger
          render={
            <Button variant="ghost" size="icon" aria-label={t('Actions for {{name}}', { name })} />
          }
        >
          <IconDots />
        </DropdownMenu.Trigger>
        <DropdownMenu.Content align="start">
          {actions.map(({ label, icon: Icon, onClick, destructive }) => (
            <DropdownMenu.Item
              key={label}
              variant={destructive ? 'destructive' : 'default'}
              onClick={onClick}
            >
              <Icon />
              {t(label)}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu>
    </StopRowClick>
  );
};
