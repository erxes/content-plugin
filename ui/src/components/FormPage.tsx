import { IconDeviceFloppy } from '@tabler/icons-react';
import { Button, cn, type Crumb, Form, Spinner, Tabs } from 'erxes-ui';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { type FieldValues, type UseFormReturn, useFormState } from 'react-hook-form';
import { ContentPage } from './ContentPage.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useLeaveGuard } from '~/lib/useLeaveGuard.ts';

const WIDTHS = { narrow: 'max-w-3xl', wide: 'max-w-6xl', full: '' } as const;

/**
 * A settings page or a record's own page, as core's Settings › Profile draws
 * one: the breadcrumb in the header, then a centered column of `FormCard`s.
 * `wide` makes room for `FormColumns`' column beside the cards; `full` is a
 * post's or a page's editor (`EditorColumns`). These pages never use the side
 * panel's rows.
 */
export const FormPage = ({
  icon,
  crumbs,
  actions,
  width = 'narrow',
  children,
}: {
  icon: NonNullable<Crumb['icon']>;
  crumbs: Crumb[];
  /** In the header: the page's one primary action, or what it shows, such as the language edited. */
  actions?: ReactNode;
  width?: keyof typeof WIDTHS;
  children: ReactNode;
}) => (
  // The page's own box scrolls. Core's ScrollArea would size the column to its widest line, which
  // pushes the cards past a phone's screen.
  <ContentPage icon={icon} crumbs={crumbs} actions={actions}>
    <div className={cn('mx-auto flex w-full min-w-0 flex-col gap-4 p-3 sm:p-6', WIDTHS[width])}>
      {children}
    </div>
  </ContentPage>
);

/**
 * The cards, and beside them on wide screens a narrower column: a live
 * preview, or a summary such as publishing and search settings.
 */
export const FormColumns = ({ aside, children }: { aside: ReactNode; children: ReactNode }) => (
  <div className="flex flex-col items-start gap-4 lg:flex-row">
    <div className="flex w-full min-w-0 flex-1 flex-col gap-4">{children}</div>
    <aside className="flex w-full min-w-0 flex-col gap-4 lg:w-80 lg:shrink-0 xl:w-96">
      {aside}
    </aside>
  </div>
);

/** One tab of an editor's settings: its label (English source text) and its cards. */
export type EditorTab = { value: string; label: string; content: ReactNode };

/**
 * The editor's settings, one tab at a time. Every tab stays mounted, so its fields keep their
 * values and checks; after a refused Save the tab with the first field in error opens, since a
 * hidden field can't show its message.
 */
const SettingsTabs = ({ tabs }: { tabs: EditorTab[] }) => {
  const t = useT();
  const [open, setOpen] = useState(tabs[0]?.value ?? '');
  const { submitCount } = useFormState();
  const panels = useRef<HTMLDivElement>(null);

  // Only a Save attempt moves the open tab, and not while the open one has a field in error.
  useEffect(() => {
    const box = panels.current;

    if (!submitCount || !box) return;

    setOpen((current) => {
      const invalid = box.querySelector('[data-tab] [aria-invalid="true"]');

      if (!invalid || box.querySelector(`[data-tab="${current}"] [aria-invalid="true"]`)) {
        return current;
      }

      return invalid.closest<HTMLElement>('[data-tab]')?.dataset.tab ?? current;
    });
  }, [submitCount]);

  return (
    <Tabs value={open} onValueChange={setOpen}>
      <Tabs.List variant="underline" className="mb-4">
        {tabs.map((tab) => (
          <Tabs.Trigger key={tab.value} value={tab.value}>
            {t(tab.label)}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      <div ref={panels}>
        {tabs.map((tab) => (
          <Tabs.Content key={tab.value} value={tab.value} keepMounted>
            <div data-tab={tab.value} className="flex flex-col gap-4">
              {tab.content}
            </div>
          </Tabs.Content>
        ))}
      </div>
    </Tabs>
  );
};

/**
 * A post's or a page's editor, laid out as the old content plugin's: the title row across the full
 * width, then the body in two thirds and the settings, in tabs, in the last third. It differs from
 * `FormColumns` because the body is the point of the page and the settings are too many to stack
 * beside it. On a phone the settings follow the body.
 */
export const EditorColumns = ({
  title,
  tabs,
  children,
}: {
  title: ReactNode;
  tabs: EditorTab[];
  children: ReactNode;
}) => (
  <div className="flex flex-col gap-4">
    {title}
    {/* The columns are as tall as the longer one, so the body's card can fill its side. */}
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3 lg:items-stretch">
      <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">{children}</div>
      <aside className="min-w-0">
        <SettingsTabs tabs={tabs} />
      </aside>
    </div>
  </div>
);

/** A card on one topic: its title, a line saying what it is for, its fields. */
export const FormCard = ({
  title,
  description,
  actions,
  grow = false,
  children,
}: {
  /** English source text, as `description`. */
  title: string;
  description?: string;
  /** Beside the title: an action that takes effect at once, such as Create key. */
  actions?: ReactNode;
  /** On a wide screen it takes the column's spare height, as an editor's body does. */
  grow?: boolean;
  children?: ReactNode;
}) => {
  const t = useT();

  return (
    <section
      className={cn(
        'flex min-w-0 flex-col gap-4 rounded-lg border bg-background p-4 sm:p-5',
        grow && 'lg:flex-1',
      )}
    >
      {/* On a phone the actions go under the title, so the description keeps the card's width. */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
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

/** Discard (off until something changed) and Save. */
const SaveButtons = <V extends FieldValues, O>({
  form,
  saving,
}: {
  form: UseFormReturn<V, unknown, O>;
  saving: boolean;
}) => {
  const t = useT();
  const { isDirty } = useFormState({ control: form.control });

  return (
    <>
      <Button type="button" variant="ghost" disabled={!isDirty} onClick={() => form.reset()}>
        {t('Discard')}
      </Button>
      <Button type="submit" disabled={saving || !isDirty}>
        {saving ? <Spinner size="sm" /> : <IconDeviceFloppy />}
        {t('Save')}
      </Button>
    </>
  );
};

/** Asks before leaving while the form, or something it keeps aside, has unsaved changes. */
const LeaveGuard = <V extends FieldValues, O>({
  form,
  unsaved,
}: {
  form: UseFormReturn<V, unknown, O>;
  unsaved: boolean;
}) => {
  const { isDirty } = useFormState({ control: form.control });

  // A save that goes on to another page navigates itself, past the guard: only links and Back ask.
  useLeaveGuard(isDirty || unsaved);

  return null;
};

/**
 * The page's one form, saved by the sticky bar at the bottom: Discard (off
 * until something changed) and Save. Not a Save per card, nor in the header;
 * an editor gives `id` and saves from its own buttons in the header instead.
 */
export const PageForm = <V extends FieldValues, O>({
  id,
  form,
  onSubmit,
  saving,
  unsaved = false,
  note,
  children,
}: {
  /** An editor's form, saved by buttons in its header (`form={id}`): no bar. */
  id?: string;
  form: UseFormReturn<V, unknown, O>;
  onSubmit: (values: O) => void;
  saving: boolean;
  /** Changes kept outside the form, such as another language's, that leaving would lose too. */
  unsaved?: boolean;
  /** In the bar, before its buttons. */
  note?: ReactNode;
  children: ReactNode;
}) => (
  <Form {...form}>
    <LeaveGuard form={form} unsaved={unsaved} />
    <form
      id={id}
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}
    >
      {children}
      {!id && (
        <div className="sticky bottom-0 flex items-center justify-end gap-2 border-t bg-background/95 py-3 backdrop-blur">
          {note}
          <SaveButtons form={form} saving={saving} />
        </div>
      )}
    </form>
  </Form>
);
