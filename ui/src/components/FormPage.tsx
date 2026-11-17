import { IconDeviceFloppy } from '@tabler/icons-react';
import { Button, cn, Form, ScrollArea, Spinner } from 'erxes-ui';
import type { ReactNode } from 'react';
import type { FieldValues, UseFormReturn } from 'react-hook-form';
import { ContentPage } from './ContentPage.tsx';
import { useT } from '~/i18n/i18n.ts';

/**
 * A settings page or a record's own page, as core's Settings › Profile draws
 * one: the breadcrumb in the header, then a centered column of `FormCard`s.
 * `wide` makes room for `FormColumns`' column beside the cards. These pages
 * never use the side panel's rows.
 */
export const FormPage = ({
  icon,
  crumbs,
  actions,
  wide = false,
  children,
}: {
  icon: React.ElementType;
  crumbs: { label: string; to?: string }[];
  /** In the header: what the page shows rather than does, such as the language edited. */
  actions?: ReactNode;
  wide?: boolean;
  children: ReactNode;
}) => (
  <ContentPage icon={icon} crumbs={crumbs} actions={actions} className="overflow-hidden">
    <ScrollArea className="min-h-0 flex-1">
      <div
        className={cn('mx-auto flex w-full flex-col gap-4 p-6', wide ? 'max-w-6xl' : 'max-w-3xl')}
      >
        {children}
      </div>
    </ScrollArea>
  </ContentPage>
);

/**
 * The cards, and beside them on wide screens a narrower column: a live
 * preview, or a summary such as publishing and search settings.
 */
export const FormColumns = ({ aside, children }: { aside: ReactNode; children: ReactNode }) => (
  <div className="flex flex-col items-start gap-4 lg:flex-row">
    <div className="flex w-full min-w-0 flex-1 flex-col gap-4">{children}</div>
    <aside className="flex w-full min-w-0 flex-col gap-4 lg:w-80 lg:shrink-0">{aside}</aside>
  </div>
);

/** A card on one topic: its title, a line saying what it is for, its fields. */
export const FormCard = ({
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
export const FormGrid = ({ columns = 2, children }: { columns?: 2 | 3; children: ReactNode }) => (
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
export const PageForm = <V extends FieldValues, O>({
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
