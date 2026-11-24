import type { Icon } from '@tabler/icons-react';
import { PanelFormRow } from 'erxes-ui';
import type { ReactNode } from 'react';
import { useT } from '~/i18n/i18n.ts';
import { useFieldError } from './RecordForm.tsx';

/**
 * One field: core's `PanelFormRow` with its label, hint and error translated. Icon and label on
 * the left, the control on the right; a long label wraps instead of being cut.
 */
export const FormRow = ({
  id,
  label,
  icon,
  required,
  hint,
  error,
  children,
}: {
  /** The control's id, so the label names it. */
  id?: string;
  /** English source text. */
  label: string;
  icon: Icon;
  required?: boolean;
  /** English source text, or text already translated, such as one with an example in code. */
  hint?: ReactNode;
  /** English source text. */
  error?: string;
  children: ReactNode;
}) => {
  const t = useT();
  // What Save found wrong with the control, when the form has not said otherwise.
  const found = useFieldError(id);

  return (
    <PanelFormRow
      label={t(label)}
      icon={icon}
      required={required}
      htmlFor={id}
      hint={typeof hint === 'string' ? t(hint) : hint}
      error={error ? t(error) : found}
    >
      {children}
    </PanelFormRow>
  );
};

/** Rows under a small heading inside the side panel, as core's panel groups a record's fields. */
export const FormSection = ({
  title,
  actions,
  children,
}: {
  /** Already translated. */
  title: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) => (
  <section className="flex flex-col gap-1 border-t pt-1 first:border-t-0 first:pt-0">
    <header className="flex h-8 items-center justify-between gap-3">
      <h3 className="text-xs font-medium">{title}</h3>
      {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
    </header>
    {children}
  </section>
);

/**
 * One of several repeated entries (a custom field, a page block): its name as
 * a sub-heading with its buttons, then its rows.
 */
export const FormRowGroup = ({
  title,
  actions,
  children,
}: {
  /** Already translated: often what the entry is called. */
  title: ReactNode;
  actions: ReactNode;
  children: ReactNode;
}) => (
  <div className="flex flex-col gap-1 border-t pt-1 pb-1 first:border-t-0 first:pt-0">
    <div className="flex h-8 items-center justify-between gap-3">
      <span className="truncate text-xs font-medium">{title}</span>
      <div className="flex shrink-0 items-center">{actions}</div>
    </div>
    {children}
  </div>
);
