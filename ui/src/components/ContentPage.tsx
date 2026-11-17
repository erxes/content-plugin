import { Breadcrumb, buttonVariants, cn, PageContainer, PageHeader } from 'erxes-ui';
import { Fragment, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useT } from '~/i18n/i18n.ts';

interface Crumb {
  /** English source text, or a record's name. */
  label: string;
  to?: string;
}

/** The page's place, as core's AppBreadcrumb draws it: ghost links, the last one the page. */
const PageBreadcrumb = ({ icon: Icon, crumbs }: { icon?: React.ElementType; crumbs: Crumb[] }) => {
  const t = useT();
  const { pathname } = useLocation();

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

          // Every crumb is a link, the last one to this page, so the header's flush start lines
          // the first one up with the content.
          const link = (
            <Link to={crumb.to ?? pathname} className={buttonVariants({ variant: 'ghost' })}>
              {body}
            </Link>
          );

          return (
            <Fragment key={`${crumb.label}|${crumb.to ?? ''}`}>
              {index > 0 && <Breadcrumb.Separator />}
              <Breadcrumb.Item>
                {isLast ? <Breadcrumb.Page>{link}</Breadcrumb.Page> : link}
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
  /** The list's `ListBar`. */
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
    {filters}
    <div className={cn('relative flex min-h-0 flex-1 flex-col overflow-auto', className)}>
      {children}
    </div>
  </PageContainer>
);
