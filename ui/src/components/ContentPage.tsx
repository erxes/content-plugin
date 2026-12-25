import { AppBreadcrumb, cn, type Crumb, PageContainer, PageHeader } from 'erxes-ui';
import type { ReactNode } from 'react';
import { useT } from '~/i18n/i18n.ts';

/**
 * A page as core draws one: the breadcrumb and the page's actions in the
 * header, the list's filter bar under it, then the body. On a phone the actions
 * go under the breadcrumb when both don't fit on one line.
 */
export const ContentPage = ({
  icon,
  crumbs,
  actions,
  filters,
  children,
  className,
}: {
  /** The first crumb's icon. */
  icon?: Crumb['icon'];
  /** Labels are English source text, or a record's name; the last one is the page. */
  crumbs: Crumb[];
  /** The page's one primary action (and a `MoreMenu`, when it has others). */
  actions?: ReactNode;
  /** The list's `ListBar`. */
  filters?: ReactNode;
  children: ReactNode;
  className?: string;
}) => {
  const t = useT();

  return (
    <PageContainer>
      {/* On a phone the actions move under the breadcrumb, and a long breadcrumb wraps. */}
      <PageHeader variant="wrap">
        <PageHeader.Start variant="flush" className="min-w-0 flex-auto">
          <AppBreadcrumb
            items={crumbs.map((crumb, index) => ({
              ...crumb,
              label: t(crumb.label),
              icon: index === 0 ? icon : crumb.icon,
            }))}
          />
        </PageHeader.Start>
        <PageHeader.End className="min-w-0">
          {/* Its own row of actions, which wraps on a phone instead of running off the screen. */}
          {actions && (
            <div className="flex min-w-0 flex-wrap items-center justify-end gap-3">{actions}</div>
          )}
        </PageHeader.End>
      </PageHeader>
      {filters}
      <div className={cn('relative flex min-h-0 flex-1 flex-col overflow-auto', className)}>
        {children}
      </div>
    </PageContainer>
  );
};
