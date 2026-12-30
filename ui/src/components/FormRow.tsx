import { PanelFormRow } from 'erxes-ui';
import type { ReactNode } from 'react';
import { useT } from '~/i18n/i18n.ts';
import { useFieldError } from './RecordForm.tsx';

/** One field: core's `PanelFormRow` with its label, hint and error translated. */
export const FormRow = ({
  id,
  label,
  required,
  hint,
  error,
  children,
}: {
  /** The control's id, so the label names it. */
  id?: string;
  /** English source text. */
  label: string;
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
      required={required}
      htmlFor={id}
      hint={typeof hint === 'string' ? t(hint) : hint}
      error={error ? t(error) : found}
    >
      {children}
    </PanelFormRow>
  );
};

/**
 * One of several repeated entries (a custom field): its name as a
 * sub-heading with its buttons, then its rows.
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
  <div className="flex flex-col gap-4 rounded-md border px-3 pt-2 pb-4">
    <div className="flex min-h-9 items-center justify-between gap-3">
      <span className="truncate text-sm font-medium">{title}</span>
      <div className="flex shrink-0 items-center">{actions}</div>
    </div>
    {children}
  </div>
);
