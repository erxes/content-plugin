import { IconDeviceFloppy } from '@tabler/icons-react';
import { Button, Form, ScrollArea, Spinner } from 'erxes-ui';
import type { ReactNode } from 'react';
import type { FieldValues, UseFormReturn } from 'react-hook-form';
import { ContentPage } from './ContentPage.tsx';
import { useT } from '~/i18n/i18n.ts';

/**
 * A settings page, as core's Settings › Profile draws one: the breadcrumb in
 * the header, then one centered column of `SettingsSection` cards. Settings
 * are not records, so they never use the side panel's rows.
 */
export const SettingsPage = ({
  icon,
  crumbs,
  children,
}: {
  icon: React.ElementType;
  crumbs: { label: string; to?: string }[];
  children: ReactNode;
}) => (
  <ContentPage icon={icon} crumbs={crumbs} className="overflow-hidden">
    <ScrollArea className="min-h-0 flex-1">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-6">{children}</div>
    </ScrollArea>
  </ContentPage>
);

/** A card of settings on one topic: its title, a line saying what it is for, its fields. */
export const SettingsSection = ({
  title,
  description,
  actions,
  children,
}: {
  /** English source text, as `description`. */
  title: string;
  description?: string;
  /** Beside the title: an action that takes effect at once, such as Create key. */
  actions?: ReactNode;
  children?: ReactNode;
}) => {
  const t = useT();

  return (
    <section className="space-y-4 rounded-lg border bg-background p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">{t(title)}</h2>
          {description && <p className="text-sm text-muted-foreground">{t(description)}</p>}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
      </div>
      {children}
    </section>
  );
};

/** Fields side by side on wider screens; `3` for short ones. */
export const SettingsGrid = ({
  columns = 2,
  children,
}: {
  columns?: 2 | 3;
  children: ReactNode;
}) => (
  <div
    className={
      columns === 3
        ? 'grid grid-cols-1 gap-4 sm:grid-cols-3'
        : 'grid grid-cols-1 gap-4 sm:grid-cols-2'
    }
  >
    {children}
  </div>
);

/**
 * The page's one form, saved by the sticky bar at the bottom: Discard (off
 * until something changed) and Save. Not a Save per card, nor in the header.
 */
export const SettingsForm = <V extends FieldValues, O>({
  form,
  onSubmit,
  saving,
  children,
}: {
  form: UseFormReturn<V, unknown, O>;
  onSubmit: (values: O) => void;
  saving: boolean;
  children: ReactNode;
}) => {
  const t = useT();
  const dirty = form.formState.isDirty;

  return (
    <Form {...form}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}
      >
        {children}
        <div className="sticky bottom-0 flex justify-end gap-2 border-t bg-background/95 py-3 backdrop-blur">
          <Button type="button" variant="ghost" disabled={!dirty} onClick={() => form.reset()}>
            {t('Discard')}
          </Button>
          <Button type="submit" disabled={saving || !dirty}>
            {saving ? <Spinner size="sm" /> : <IconDeviceFloppy />}
            {t('Save')}
          </Button>
        </div>
      </form>
    </Form>
  );
};
