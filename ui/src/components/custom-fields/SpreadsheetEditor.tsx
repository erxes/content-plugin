import { IconPlus, IconTableImport, IconUpload } from '@tabler/icons-react';
import { Button, Spinner, useItemKeys } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';
import { gridOf, MIN_COLUMNS, withColumn, withRow } from '~/lib/spreadsheet.ts';
import type { Attacher } from '~/components/media/useAttach.tsx';
import { DropZone } from '~/components/media/DropZone.tsx';
import { type GridProps, SpreadsheetGrid } from './SpreadsheetGrid.tsx';
import { useSpreadsheetUpload } from './useSpreadsheetUpload.tsx';

/** Add a row or column, or fill the grid from another file; the count of rows at the end. */
const Actions = ({
  table,
  onChange,
  upload,
}: Pick<GridProps, 'table' | 'onChange'> & { upload: Attacher | null }) => {
  const t = useT();

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" variant="secondary" onClick={() => onChange(withRow(table))}>
        <IconPlus />
        {t('Add row')}
      </Button>
      <Button type="button" variant="secondary" onClick={() => onChange(withColumn(table))}>
        <IconPlus />
        {t('Add column')}
      </Button>
      {upload && (
        <Button
          type="button"
          variant="secondary"
          disabled={upload.uploading}
          onClick={upload.choose}
        >
          {upload.uploading ? <Spinner size="sm" /> : <IconUpload />}
          {t('Replace from file')}
        </Button>
      )}
      <span className="ml-auto text-xs text-muted-foreground">
        {t('Rows: {{count}}', { count: table.length - 1 })}
      </span>
    </div>
  );
};

/**
 * A spreadsheet custom field: a grid of text cells, the first row its headings. An empty one
 * offers to read an Excel or CSV file; cells copied from Excel or Google Sheets fill the grid
 * from the cell they are pasted into, growing it to fit.
 */
export const SpreadsheetEditor = ({
  label,
  value,
  onChange,
}: {
  /** Already translated: what the grid is called. */
  label: string;
  value: string[][];
  onChange: (table: string[][]) => void;
}) => {
  const t = useT();
  const table = gridOf(value);
  const upload = useSpreadsheetUpload(onChange);

  const empty = table.every((row) => row.every((cell) => !cell.trim()));

  const grid: GridProps = {
    table,
    onChange,
    keys: {
      rows: useItemKeys(table.length),
      columns: useItemKeys(table[0]?.length ?? MIN_COLUMNS),
    },
  };

  return (
    <fieldset aria-label={label} className="flex min-w-0 flex-col gap-2">
      {upload.input}
      {empty && (
        <DropZone attacher={upload} icon={IconTableImport} label="Upload an Excel or CSV file" />
      )}
      <SpreadsheetGrid {...grid} />
      <Actions {...grid} upload={empty ? null : upload} />
      <p className="text-xs text-muted-foreground">
        {t('Paste cells from Excel or Google Sheets to fill the grid from where you paste.')}
      </p>
    </fieldset>
  );
};
