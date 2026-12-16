import { memberQueries } from '@erxes/core-contract/client';
import { IconFileSpreadsheet } from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, memberName, useFormat } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';
import { useErrorToast } from '~/lib/errors.ts';
import { POST_EVENTS } from './AuditLogCard.tsx';
import type { Byline, SheetText } from './reportSheets.ts';
import type { Workbook } from './workbooks.ts';

/** A Monday, to name each weekday in the member's language. */
const MONDAY = new Date(2024, 0, 1, 12);

/**
 * Downloads a report page as an Excel file named for the website, the page and the period.
 * `workbook` gathers what the page shows when the button is pressed, fetching what it lacks.
 */
export const ExportButton = ({
  fileName,
  workbook,
  disabled = false,
}: {
  fileName: string;
  workbook: () => Workbook | Promise<Workbook>;
  disabled?: boolean;
}) => {
  const t = useT();
  const format = useFormat();
  const queryClient = useQueryClient();
  const onError = useErrorToast();

  /** The team, then whoever of `ids` has left it, by id. */
  const membersById = async (ids: string[]) => {
    const team = (await queryClient.query(memberQueries.team)).data;
    const known = new Set(team.map((member) => member.id));
    const missing = [...new Set(ids.filter((id) => !known.has(id)))].toSorted();

    const others = missing.length
      ? (await queryClient.query(memberQueries.byIds(missing))).data
      : [];

    return new Map([...team, ...others].map((member) => [member.id, member]));
  };

  const download = useMutation({
    mutationFn: async () => {
      const [{ default: writeXlsxFile }, book] = await Promise.all([
        import('write-excel-file/browser'),
        workbook(),
      ]);

      const members = await membersById(book.members);

      const writerName = (writer: Byline) => {
        const member = writer.authorId ? members.get(writer.authorId) : undefined;

        if (writer.authorKind === 'member' && member) return memberName(member);

        if (writer.authorName) return writer.authorName;

        return t(writer.authorKind === 'customer' ? 'Customer' : 'Website');
      };

      const text: SheetText = {
        t,
        writerName,
        eventText: (kind, title) => t(POST_EVENTS[kind].text, { title }),
        weekday: (day) => format.date(new Date(MONDAY.getTime() + (day - 1) * 86_400_000), 'EEEE'),
      };

      await writeXlsxFile(book.sheets(text)).toFile(`${fileName}.xlsx`);
    },
    onError,
  });

  return (
    <Button
      variant="outline"
      disabled={disabled || download.isPending}
      onClick={() => download.mutate()}
    >
      <IconFileSpreadsheet />
      {t('Export to Excel')}
    </Button>
  );
};
