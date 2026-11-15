import type { Icon } from '@tabler/icons-react';
import type { UseQueryResult } from '@tanstack/react-query';
import {
  cn,
  PanelField,
  PanelFormLayout,
  PanelSection,
  Skeleton,
  Spinner,
  type TRecordDraftProps,
} from 'erxes-ui';
import { type ReactNode, useState } from 'react';
import { useT } from '~/i18n/i18n.ts';
import { addContentStyles } from '~/pluginStyles.ts';

// Core draws the plugin's record slots in its own panel, maybe before any content page loads.
addContentStyles();

/** A group of a record's rows in core's side panel, under a plain heading (English source text). */
export const Section = ({
  title,
  icon,
  children,
}: {
  title: string;
  icon?: Icon;
  children: ReactNode;
}) => {
  const t = useT();

  return (
    <PanelSection title={t(title)} icon={icon}>
      {children}
    </PanelSection>
  );
};

/** One read-only row, as core's panel shows it: icon and label, then the value. */
export const Field = ({
  label,
  icon,
  children,
}: {
  /** English source text. */
  label: string;
  icon: Icon;
  children: ReactNode;
}) => {
  const t = useT();

  return (
    <PanelField label={t(label)} icon={icon}>
      <span className="flex min-h-7 min-w-0 items-center px-2">{children}</span>
    </PanelField>
  );
};

/** The header's title while its record loads, then its name, or why it could not be read. */
export const PanelTitle = <T,>({
  query,
  title,
}: {
  query: UseQueryResult<T>;
  title: (record: T) => string;
}) => {
  const t = useT();

  if (query.isPending) return <Skeleton className="h-4 w-32" />;

  return (
    <span className="truncate">
      {query.data ? title(query.data) || t('Untitled') : query.error?.message}
    </span>
  );
};

/** A slot's body once its record loads; a spinner before and the error if it fails. */
export const Loaded = <T,>({
  query,
  children,
}: {
  query: UseQueryResult<T>;
  children: (record: T) => ReactNode;
}) => {
  if (query.isPending) return <Spinner area="lg" />;

  if (query.isError) {
    return (
      <p role="alert" className="p-3 text-xs text-destructive">
        {query.error.message}
      </p>
    );
  }

  return children(query.data);
};

/** A muted line, such as "No other language to write in" (English source text). */
export const Muted = ({ text, inset = false }: { text: string; inset?: boolean }) => {
  const t = useT();

  return <p className={cn('py-2 text-xs text-muted-foreground', inset && 'px-3')}>{t(text)}</p>;
};

/**
 * A record's fields as core's panel form: its rows, then Cancel and Save. Nothing saves until
 * Save. Read-only, the rows show without the buttons and can't be changed.
 */
export const RecordForm = ({
  busy,
  readOnly = false,
  saveLabel,
  onSubmit,
  onCancel,
  children,
}: {
  busy?: boolean;
  readOnly?: boolean;
  /** English source text; "Save" when omitted. */
  saveLabel?: string;
  onSubmit: (form: FormData) => void;
  onCancel: () => void;
  children: ReactNode;
}) => {
  const t = useT();

  if (readOnly) {
    return (
      <fieldset disabled className="flex flex-col gap-1">
        {children}
      </fieldset>
    );
  }

  return (
    <form action={onSubmit} className="flex min-h-0 flex-1 flex-col">
      <PanelFormLayout
        onCancel={onCancel}
        saving={busy}
        saveLabel={saveLabel ? t(saveLabel) : undefined}
      >
        {children}
      </PanelFormLayout>
    </form>
  );
};

/**
 * A Detail form's key: it changes when the record does and when Cancel is pressed, so the form
 * starts again from the saved record.
 */
export const useResetKey = (version: string | Date) => {
  const [resets, setResets] = useState(0);

  return {
    key: `${String(version)}-${resets}`,
    reset: () => setResets((count) => count + 1),
  };
};

/** The website a draft is for: what its list passed to `openNew(type, { websiteId })`. */
export const draftWebsiteId = ({ defaults }: Pick<TRecordDraftProps, 'defaults'>) =>
  typeof defaults.websiteId === 'string' ? defaults.websiteId : '';

/** A draft opened without a website, which no list does. */
export const NoWebsite = () => <Muted inset text="Open it from one of a website's lists." />;
