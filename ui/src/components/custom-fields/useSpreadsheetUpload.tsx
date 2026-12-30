import { useToast } from 'erxes-ui';
import { useRef, useState } from 'react';
import { useT } from '~/i18n/i18n.ts';
import { readSpreadsheet, SPREADSHEET_FILES, SpreadsheetFileError } from '~/lib/spreadsheetFile.ts';
import type { Uploader } from '~/components/media/useAttach.tsx';

/**
 * Reads a chosen or dropped Excel or CSV file into the grid, in the browser: the cells are the
 * field's value, so the file itself is not kept. A file that can't fill it is refused with a
 * toast saying why.
 */
export const useSpreadsheetUpload = (onTable: (table: string[][]) => void): Uploader => {
  const t = useT();
  const { toast } = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);

  const read = async (file: File) => {
    setReading(true);

    try {
      onTable(await readSpreadsheet(file));
    } catch (error) {
      if (!(error instanceof SpreadsheetFileError)) throw error;

      toast({ title: t(error.message), variant: 'destructive' });
    } finally {
      setReading(false);
    }
  };

  const attach = (files: FileList | null) => {
    const file = files?.[0];

    if (file) void read(file);
  };

  return {
    attach,
    uploading: reading,
    choose: () => input.current?.click(),
    input: (
      <input
        ref={input}
        type="file"
        className="hidden"
        accept={SPREADSHEET_FILES}
        onChange={(event) => {
          attach(event.target.files);
          // The same file can be read again after the grid changed.
          event.target.value = '';
        }}
      />
    ),
  };
};
