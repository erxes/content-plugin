import type { Icon } from '@tabler/icons-react';
import { Button, RecordTable, useFormat } from 'erxes-ui';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '~/i18n/i18n.ts';

/**
 * The cell that opens a record: a link with `to`, else a button. `depth`
 * indents it under its parent, for trees.
 */
export const NameCell = ({
  to,
  onClick,
  depth = 0,
  children,
}: {
  to?: string;
  onClick?: () => void;
  depth?: number;
  children: ReactNode;
}) => (
  <Button
    variant="ghost"
    className="w-full justify-start"
    render={to ? <Link to={to} /> : undefined}
    onClick={onClick}
  >
    {depth > 0 && (
      <span
        aria-hidden
        className="w-(--tree-indent) shrink-0"
        style={{ '--tree-indent': `${depth * 1.25}rem` }}
      />
    )}
    {children}
  </Button>
);

/** A time as members read it, or nothing. */
export const DateCell = ({ value }: { value: Date | string | null }) => {
  const format = useFormat();

  return <span className="truncate px-2">{value ? format.dateTime(value) : ''}</span>;
};

/** A slug, code or address. */
export const CodeCell = ({ children }: { children: ReactNode }) => (
  <span className="truncate px-2 font-mono text-xs">{children}</span>
);

/** A column head as core's lists draw one: the field's icon and its name (English source text). */
export const Head = ({ icon, label }: { icon: Icon; label: string }) => {
  const t = useT();

  return <RecordTable.InlineHead icon={icon} label={t(label)} />;
};

/** `header` for a column: the field's icon and name, the same icon its form row and filter use. */
export const head = (icon: Icon, label: string) => () => <Head icon={icon} label={label} />;
