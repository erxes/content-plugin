import { Breadcrumb, buttonVariants, cn, PageContainer, PageHeader } from 'erxes-ui';
import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '~/i18n/i18n.ts';

interface Crumb {
  /** English source text, or a record's name. */
  label: string;
  to?: string;
}

/** The page's place, as core's AppBreadcrumb draws it: ghost links, the last one the page. */
const PageBreadcrumb = ({ icon: Icon, crumbs }: { icon?: React.ElementType; crumbs: Crumb[] }) => {
  const t = useT();

  return (
    <Breadcrumb>
      <Breadcrumb.List>
        {crumbs.map((crumb, index) => {
          const isLast = index === crumbs.length - 1;
          const body = (
            <>
              {index === 0 && Icon && <Icon />}
              {t(crumb.label)}
            </>
          );

          return (
            <Fragment key={`${crumb.label}|${crumb.to ?? ''}`}>
              {index > 0 && <Breadcrumb.Separator />}
              <Breadcrumb.Item>
                {isLast || !crumb.to ? (
                  <Breadcrumb.Page>
                    <span className={buttonVariants({ variant: 'ghost' })}>{body}</span>
                  </Breadcrumb.Page>
                ) : (
                  <Link to={crumb.to} className={buttonVariants({ variant: 'ghost' })}>
                    {body}
                  </Link>
                )}
              </Breadcrumb.Item>
            </Fragment>
          );
        })}
      </Breadcrumb.List>
    </Breadcrumb>
  );
};

/**
 * A page as core draws one: the breadcrumb and the page's actions in the
 * header, the list's filter bar under it, then the body.
 */
export const ContentPage = ({
  icon,
  crumbs,
  actions,
  filters,
  children,
  className,
}: {
  icon?: React.ElementType;
  crumbs: Crumb[];
  /** The page's one primary action (and a `MoreMenu`, when it has others). */
  actions?: ReactNode;
  /** A `ListFilter`. */
  filters?: ReactNode;
  children: ReactNode;
  className?: string;
}) => (
  <PageContainer>
    <PageHeader>
      <PageHeader.Start variant="flush">
        <PageBreadcrumb icon={icon} crumbs={crumbs} />
      </PageHeader.Start>
      <PageHeader.End>{actions}</PageHeader.End>
    </PageHeader>
    {filters && <div className="flex min-h-10 items-center border-b px-3">{filters}</div>}
    <div className={cn('relative flex min-h-0 flex-1 flex-col overflow-auto', className)}>
      {children}
    </div>
  </PageContainer>
);

/**
 * A group of rows under a small heading, as core's side panel groups a
 * record's fields. Rows are `FormRow`s; `actions` sit beside the heading.
 */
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
  <section className={cn('border-b pt-1 last:border-b-0', className)}>
    {(title || actions) && (
      <header className="flex h-10 items-center justify-between gap-3 px-3">
        {title && <h3 className="text-xs font-medium">{title}</h3>}
        {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
      </header>
    )}
    {children != null && <div className="flex min-w-0 flex-col gap-1 px-3 pb-2">{children}</div>}
  </section>
);
