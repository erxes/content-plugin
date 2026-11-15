import type { Icon } from '@tabler/icons-react';
import { Button, Sheet, Spinner } from 'erxes-ui';
import { useQueryState } from 'nuqs';
import type { ReactNode } from 'react';
import { useT } from '~/i18n/i18n.ts';

/**
 * `?<key>=<id>` opens that record in the side panel, `?<key>=new` a blank one.
 * The filter bar's params stay as they are.
 */
export const useSheetParam = (key: string) => {
  const [openId, setOpenId] = useQueryState(key);

  return {
    openId,
    isNew: openId === 'new',
    open: (id = 'new') => void setOpenId(id),
    close: () => void setOpenId(null),
  };
};

/** The side panel: a title and ✕ over its content. Open while `open`. */
export const SideSheet = ({
  open,
  title,
  description,
  size = 'md',
  onClose,
  children,
}: {
  open: boolean;
  /** English source text, or already translated. */
  title: string;
  description?: string;
  size?: 'md' | 'lg' | 'xl';
  onClose: () => void;
  children: ReactNode;
}) => {
  const t = useT();

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <Sheet.View size={size}>
        <Sheet.Header>
          <Sheet.Title>{t(title)}</Sheet.Title>
          <Sheet.Description className="sr-only">{t(description ?? title)}</Sheet.Description>
          <Sheet.Close />
        </Sheet.Header>
        {open && children}
      </Sheet.View>
    </Sheet>
  );
};

/**
 * A form laid out like core's new-record panel: one row per field, then Cancel
 * and Save. Nothing saves until Save.
 */
export const SheetForm = ({
  busy,
  onSubmit,
  onCancel,
  children,
}: {
  busy?: boolean;
  onSubmit: (form: FormData) => void;
  onCancel: () => void;
  children: ReactNode;
}) => {
  const t = useT();

  return (
    <form action={onSubmit} className="flex min-h-0 flex-1 flex-col bg-background">
      <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-3">{children}</div>
      <div className="flex shrink-0 justify-end gap-1 border-t p-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          {t('Cancel')}
        </Button>
        <Button type="submit" size="sm" disabled={busy}>
          {busy && <Spinner size="sm" />}
          {t('Save')}
        </Button>
      </div>
    </form>
  );
};

/** A form in the side panel: `SideSheet` holding a `SheetForm`. */
export const FormSheet = ({
  busy,
  onSubmit,
  children,
  ...sheet
}: Omit<Parameters<typeof SideSheet>[0], 'children'> & {
  busy?: boolean;
  onSubmit: (form: FormData) => void;
  children: ReactNode;
}) => (
  <SideSheet {...sheet}>
    <SheetForm busy={busy} onSubmit={onSubmit} onCancel={sheet.onClose}>
      {children}
    </SheetForm>
  </SideSheet>
);

/**
 * One field, as core's side panel lays it out: icon and label on the left, the
 * control (or, without `id`, the value) on the right, its error or hint under it.
 */
export const FormRow = ({
  id,
  label,
  icon: RowIcon,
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
  /** English source text. */
  hint?: string;
  /** English source text. */
  error?: string;
  children: ReactNode;
}) => {
  const t = useT();
  const name = (
    <>
      <RowIcon className="size-3.5 shrink-0" aria-hidden />
      <span className="truncate">
        {t(label)}
        {required && <span className="text-destructive"> *</span>}
      </span>
    </>
  );
  const labelClass = 'flex min-w-0 items-center gap-1.5 text-xs font-medium text-accent-foreground';

  return (
    <div className="grid min-h-7 grid-cols-field items-center gap-x-2 gap-y-0.5">
      {/* A row that shows a value, not a control, names it with plain text. */}
      {id ? (
        <label htmlFor={id} className={labelClass}>
          {name}
        </label>
      ) : (
        <span className={labelClass}>{name}</span>
      )}
      <div className="min-w-0 text-xs">{children}</div>
      {error ? (
        <span role="alert" className="col-start-2 text-xs text-destructive">
          {t(error)}
        </span>
      ) : (
        hint && <span className="col-start-2 text-xs text-muted-foreground">{t(hint)}</span>
      )}
    </div>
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
