import { memberQueries } from '@erxes/core-contract/client';
import { IconFileSpreadsheet } from '@tabler/icons-react';
import { useMutation } from '@tanstack/react-query';
import { Button, memberName, useMembersById } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';
import { useErrorToast } from '~/lib/errors.ts';
import { reportSheets, type Reports } from './reportSheets.ts';

/** Downloads the reports on the page as an Excel file named for the website and period. */
export const ExportButton = ({ data, fileName }: { data: Reports; fileName: string }) => {
  const t = useT();
  const onError = useErrorToast();

  const members = useMembersById(
    data.writers.flatMap((writer) =>
      writer.authorKind === 'member' && writer.authorId ? [writer.authorId] : [],
    ),
    memberQueries,
  );

  const writerName = (writer: Reports['writers'][number]) => {
    const member = writer.authorId ? members.get(writer.authorId) : undefined;

    if (writer.authorKind === 'member' && member) return memberName(member);

    if (writer.authorName) return writer.authorName;

    return t(writer.authorKind === 'customer' ? 'Customer' : 'Website');
  };

  const download = useMutation({
    mutationFn: async () => {
      const { default: writeXlsxFile } = await import('write-excel-file/browser');

      await writeXlsxFile(reportSheets(data, { t, writerName })).toFile(`${fileName}.xlsx`);
    },
    onError,
  });

  return (
    <Button variant="outline" disabled={download.isPending} onClick={() => download.mutate()}>
      <IconFileSpreadsheet />
      {t('Export to Excel')}
    </Button>
  );
};
