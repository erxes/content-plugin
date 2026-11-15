import type { Icon } from '@tabler/icons-react';
import { Button, cn, Sheet } from 'erxes-ui';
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
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3">{children}</div>
      <div className="flex shrink-0 justify-end gap-1 border-t p-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          {t('Cancel')}
        </Button>
        <Button type="submit" size="sm" disabled={busy}>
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
 * One field: its icon and label beside the control. `stacked` puts the label
 * above, for a text area or a list.
 */
export const FormRow = ({
  id,
  label,
  icon: RowIcon,
  required,
  stacked,
  hint,
  error,
  children,
}: {
  id?: string;
  /** English source text. */
  label: string;
  icon: Icon;
  required?: boolean;
  stacked?: boolean;
  /** English source text. */
  hint?: string;
  /** English source text. */
  error?: string;
  children: ReactNode;
}) => {
  const t = useT();

  return (
    <div className="flex flex-col gap-1">
      <div
        className={cn(
          'min-h-7 gap-x-2',
          stacked ? 'flex flex-col gap-y-1.5' : 'grid grid-cols-field items-center',
        )}
      >
        <label
          htmlFor={id}
          className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-accent-foreground"
        >
          <RowIcon className="size-3.5 shrink-0" aria-hidden />
          <span className="truncate">
            {t(label)}
            {required && <span className="text-destructive"> *</span>}
          </span>
        </label>
        {children}
      </div>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {t(error)}
        </p>
      ) : (
        hint && <p className="text-xs text-muted-foreground">{t(hint)}</p>
      )}
    </div>
  );
};
