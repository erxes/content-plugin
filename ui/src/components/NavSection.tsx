import { IconChevronRight } from '@tabler/icons-react';
import { cn, Collapsible, Sidebar } from 'erxes-ui';
import { type ElementType, type ReactNode, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

/** Whether the address is `to` or under it, as erxes-ui's `NavigationMenuLinkItem` lights up. */
export const useOnPath = (to: string) => {
  const { pathname } = useLocation();

  return pathname === to || pathname.startsWith(`${to}/`);
};

/** A number beside a sidebar entry, such as how many wait; nothing at zero. */
export const NavCount = ({ count, className }: { count: number; className?: string }) =>
  count > 0 ? <Sidebar.MenuBadge className={className}>{count}</Sidebar.MenuBadge> : null;

/**
 * A sidebar link with links under it that fold open and shut, as the caret beside it says. It is
 * open while the address is in it (`inSection`) and folded elsewhere, unless the member says
 * otherwise.
 * `badge` shows beside it while it is folded, as its links' counts are then out of sight.
 */
export const NavSection = ({
  to,
  icon: Icon,
  name,
  isActive,
  inSection,
  badge,
  children,
}: {
  to: string;
  icon: ElementType;
  /** Translated. */
  name: string;
  /** `whenFolded`: lit in its section only while folded, when its links can't show which is open. */
  isActive: boolean | 'whenFolded';
  inSection: boolean;
  badge?: ReactNode;
  children: ReactNode;
}) => {
  // The member's fold or unfold holds while the address stays in the section, or out of it.
  const [choice, setChoice] = useState<{ open: boolean; inSection: boolean } | null>(null);
  const open = choice?.inSection === inSection ? choice.open : inSection;
  const lit = isActive === 'whenFolded' ? inSection && !open : isActive;

  return (
    <Sidebar.MenuItem>
      <Collapsible open={open} onOpenChange={(next) => setChoice({ open: next, inSection })}>
        <Sidebar.MenuButton
          isActive={lit}
          aria-current={lit ? 'page' : undefined}
          render={<Link to={to} />}
        >
          <Icon className={cn('text-accent-foreground', lit && 'text-primary-text')} />
          <span className="min-w-0 flex-1 truncate pr-6">{name}</span>
        </Sidebar.MenuButton>
        {!open && badge}
        <Collapsible.Trigger render={<Sidebar.MenuAction />} aria-label={name}>
          <IconChevronRight className="transition-transform duration-250 ease-out-quint in-data-panel-open:rotate-90 motion-reduce:transition-none" />
        </Collapsible.Trigger>
        <Collapsible.Panel>
          <Sidebar.Sub>{children}</Sidebar.Sub>
        </Collapsible.Panel>
      </Collapsible>
    </Sidebar.MenuItem>
  );
};

/** A link under a `NavSection`, set in from it, icon and all. */
export const NavSubLink = ({
  to,
  icon: Icon,
  name,
  count = 0,
  search = '',
  children,
}: {
  to: string;
  icon: ElementType;
  /** Translated. */
  name: string;
  count?: number;
  /** A query the link carries along, such as a report's period; it doesn't decide when it is lit. */
  search?: string;
  /** Links under it, in a `Sidebar.Sub`. */
  children?: ReactNode;
}) => {
  const isActive = useOnPath(to);

  return (
    <Sidebar.SubItem>
      <Sidebar.SubButton
        isActive={isActive}
        aria-current={isActive ? 'page' : undefined}
        render={<Link to={`${to}${search}`} />}
      >
        <Icon />
        <span className="min-w-0 flex-1 truncate">{name}</span>
        {count > 0 && <span className="text-xs font-medium tabular-nums">{count}</span>}
      </Sidebar.SubButton>
      {children}
    </Sidebar.SubItem>
  );
};
