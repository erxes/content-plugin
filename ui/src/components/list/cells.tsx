import { IconChevronRight, IconCornerDownRight, type Icon } from '@tabler/icons-react';
import { Button, cn, RecordTable, useFormat } from 'erxes-ui';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '~/i18n/i18n.ts';
import type { TreePlace } from '~/lib/tree.ts';
import type { TreeFold } from './useTreeFold.ts';

/**
 * What sits before a tree row's name: a chevron that folds the rows under it, or for a row under
 * another, a corner arrow pointing back up to it. Rows at the top with nothing under them keep
 * the room, so every name lines up.
 */
const TreeMark = ({ tree, fold }: { tree: TreePlace; fold: TreeFold }) => {
  const t = useT();

  if (tree.children > 0) {
    const folded = fold.isFolded(tree.id);

    return (
      // A plain button: erxes-ui's all tint on hover, and the fold has no hover change. It keeps
      // their focus ring, and its own box, so the name beside it never squeezes it out of line.
      <button
        type="button"
        aria-expanded={!folded}
        aria-label={t(folded ? 'Expand' : 'Collapse')}
        onClick={() => fold.toggle(tree.id)}
        className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring/70 focus-visible:outline-solid"
      >
        <IconChevronRight
          className={cn(
            'size-4 text-muted-foreground transition-transform',
            !folded && 'rotate-90',
          )}
        />
      </button>
    );
  }

  return (
    <span aria-hidden className="flex size-7 shrink-0 items-center justify-center">
      {tree.depth > 0 && <IconCornerDownRight className="size-4 text-muted-foreground/70" />}
    </span>
  );
};

/**
 * The cell that opens a record: a link with `to`, else a button. In a tree list (`tree` and
 * `fold`) it sits indented under its parent, with the fold button or the arrow before it, and a
 * parent shows how many rows are under it.
 */
export const NameCell = ({
  to,
  onClick,
  tree,
  fold,
  children,
}: {
  to?: string;
  onClick?: () => void;
  tree?: TreePlace;
  fold?: TreeFold;
  children: ReactNode;
}) => {
  const button = (
    <Button
      variant="ghost"
      className="w-full min-w-0 justify-start"
      render={to ? <Link to={to} /> : undefined}
      onClick={onClick}
    >
      {children}
      {tree && tree.children > 0 && (
        <span className="text-xs text-muted-foreground tabular-nums">{tree.children}</span>
      )}
    </Button>
  );

  if (!tree || !fold?.nested) return button;

  return (
    <div className="flex w-full min-w-0 items-center">
      {tree.depth > 0 && (
        <span
          aria-hidden
          className="w-(--tree-indent) shrink-0"
          style={{ '--tree-indent': `${tree.depth * 1.5}rem` }}
        />
      )}
      <TreeMark tree={tree} fold={fold} />
      {button}
    </div>
  );
};

/**
 * Plain text, cut off with an ellipsis where its column ends; hovering shows it whole. A block,
 * because an inline span ignores `truncate` and runs over the columns beside it, with a line height
 * of its own, because the table's is 0 and would cut the whole text off.
 */
export const TextCell = ({ className, children }: { className?: string; children: string }) => (
  <span className={cn('block truncate px-2 leading-normal', className)} title={children}>
    {children}
  </span>
);

/** A time as members read it, or nothing. */
export const DateCell = ({ value }: { value: Date | string | null }) => {
  const format = useFormat();

  return <TextCell>{value ? format.dateTime(value) : ''}</TextCell>;
};

/** A slug, code or address. */
export const CodeCell = ({ children }: { children: string }) => (
  <TextCell className="font-mono text-xs">{children}</TextCell>
);

/** A figure, set to the right so its digits line up down the column. */
export const FigureCell = ({ value }: { value: string }) => (
  <span className="block w-full px-2 text-right tabular-nums">{value}</span>
);

/** A column head as core's lists draw one: the field's icon and its name (English source text). */
const Head = ({ icon, label }: { icon: Icon; label: string }) => {
  const t = useT();

  return <RecordTable.InlineHead icon={icon} label={t(label)} />;
};

/** `header` for a column: the field's icon and name, the same icon its form row and filter use. */
export const head = (icon: Icon, label: string) => () => <Head icon={icon} label={label} />;
