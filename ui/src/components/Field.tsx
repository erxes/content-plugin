import { cn, Label } from 'erxes-ui';
import type { ReactNode } from 'react';
import { useT } from '~/i18n/i18n.ts';

/** A labelled control with its hint or error underneath. The label and messages are English source text. */
export const Field = ({
  id,
  label,
  error,
  description,
  className,
  children,
}: {
  id?: string;
  label: string;
  error?: string;
  description?: string;
  className?: string;
  children: ReactNode;
}) => {
  const t = useT();

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <Label htmlFor={id}>{t(label)}</Label>
      {children}
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {t(error)}
        </p>
      ) : (
        description && <p className="text-xs text-muted-foreground">{t(description)}</p>
      )}
    </div>
  );
};

/** A switch row inside a bordered list, as the forms show yes/no settings. */
export const SwitchRow = ({ label, children }: { label: string; children: ReactNode }) => {
  const t = useT();

  return (
    <div className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm font-medium">
      {t(label)}
      {children}
    </div>
  );
};
