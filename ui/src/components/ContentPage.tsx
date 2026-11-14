import { Breadcrumb, Button, buttonVariants, cn, PageHeader } from 'erxes-ui';
import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '../lib/i18n.ts';

interface Crumb {
  label: string;
  to?: string;
}

/** Standard page: breadcrumb header with actions, then scrollable content. */
export const ContentPage = ({
  icon: Icon,
  crumbs,
  actions,
  tabs,
  toolbar,
  children,
  className,
}: {
  icon?: React.ElementType;
  crumbs: Crumb[];
  actions?: ReactNode;
  /** Sections that share this menu item, see `SectionTabs`. */
  tabs?: ReactNode;
  toolbar?: ReactNode;
  children: ReactNode;
  className?: string;
}) => {
  const t = useT();

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <PageHeader>
        <PageHeader.Start>
          <Breadcrumb>
            <Breadcrumb.List className="gap-1">
              {crumbs.map((crumb, index) => {
                const isLast = index === crumbs.length - 1;

                return (
                  <Fragment key={`${crumb.label}|${crumb.to ?? ''}`}>
                    <Breadcrumb.Item>
                      {crumb.to && !isLast ? (
                        <Link to={crumb.to} className={buttonVariants({ variant: 'ghost' })}>
                          {index === 0 && Icon && <Icon />}
                          {t(crumb.label)}
                        </Link>
                      ) : (
                        <Button variant="ghost" className="pointer-events-none" tabIndex={-1}>
                          {index === 0 && Icon && <Icon />}
                          {t(crumb.label)}
                        </Button>
                      )}
                    </Breadcrumb.Item>
                    {!isLast && <Breadcrumb.Separator />}
                  </Fragment>
                );
              })}
            </Breadcrumb.List>
          </Breadcrumb>
        </PageHeader.Start>
        <PageHeader.End>{actions}</PageHeader.End>
      </PageHeader>
      {tabs}
      {toolbar && (
        <div className="flex flex-wrap items-center gap-2 border-b bg-background px-3 py-2">
          {toolbar}
        </div>
      )}
      <div className={cn('min-h-0 flex-1 overflow-auto', className)}>{children}</div>
    </div>
  );
};

export const PageSection = ({
  title,
  actions,
  children,
  className,
}: {
  title?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}) => (
  <section className={cn('rounded-lg border bg-background', className)}>
    {(title || actions) && (
      <header
        className={cn(
          'flex items-center justify-between gap-3 px-4 py-3',
          children != null && 'border-b',
        )}
      >
        {title && <h2 className="text-sm font-semibold">{title}</h2>}
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </header>
    )}
    {children != null && <div>{children}</div>}
  </section>
);
