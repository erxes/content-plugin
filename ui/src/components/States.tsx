import { Empty, cn } from 'erxes-ui';
import type { ReactNode } from 'react';

export const EmptyState = ({
  icon: Icon,
  title,
  description,
  className,
}: {
  icon: React.ElementType;
  title: string;
  description?: ReactNode;
  className?: string;
}) => (
  <Empty className={cn('my-12', className)}>
    <Empty.Header>
      <Empty.Media variant="icon">
        <Icon />
      </Empty.Media>
      <Empty.Title>{title}</Empty.Title>
      {description && <Empty.Description>{description}</Empty.Description>}
    </Empty.Header>
  </Empty>
);
