import { memberQueries } from '@erxes/core-contract/client';
import {
  IconChevronDown,
  IconCopy,
  IconDownload,
  IconFileSpreadsheet,
  IconFileTypePdf,
} from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, DropdownMenu, memberName, toast, useFormat } from 'erxes-ui';
import { createContext, use } from 'react';
import { useT } from '~/i18n/i18n.ts';
import { useErrorToast } from '~/lib/errors.ts';
import { POST_EVENTS } from './postEvents.ts';
import {
  type Heading,
  printHtml,
  sheetsAsHtml,
  sheetsAsText,
  withHeading,
} from './exportFormats.ts';
import { daysOf } from './period.ts';
import { usePeriod } from './PeriodPicker.tsx';
import type { Byline, SheetText } from './reportSheets.ts';
import type { Workbook } from './workbooks.ts';

/** The report page's title, which a card's export starts its own with. */
export const ExportTitle = createContext('');

/** A Monday, to name each weekday in the member's language. */
const MONDAY = new Date(2024, 0, 1, 12);

const FORMATS = ['excel', 'pdf', 'copy'] as const;

type Format = (typeof FORMATS)[number];

type Range = Parameters<typeof daysOf>[0];

/** The days the report's period, or a card's `own`, covers, as its heading and file name say them. */
const usePeriodText = (own?: Range) => {
  const t = useT();
  const page = usePeriod();
  const { from, to } = daysOf(own ?? page.range);

  return from ? `${from} – ${to}` : t('All time, up to {{day}}', { day: to });
};

/** The sheets of a report's workbook, written in the member's words. */
const useSheetsOf = (workbook: () => Workbook | Promise<Workbook>) => {
  const t = useT();
  const format = useFormat();
  const queryClient = useQueryClient();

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

  return async () => {
    const book = await workbook();
    const members = await membersById(book.members);

    const nameOf = (id: string) => {
      const member = members.get(id);

      return member && memberName(member);
    };

    const writerName = (writer: Byline) => {
      const name =
        writer.authorKind === 'member' && writer.authorId ? nameOf(writer.authorId) : undefined;

      if (name) return name;

      if (writer.authorName) return writer.authorName;

      return t(writer.authorKind === 'customer' ? 'Customer' : 'Website');
    };

    const text: SheetText = {
      t,
      writerName,
      memberName: nameOf,
      eventText: (kind, postTitle) => t(POST_EVENTS[kind].text, { title: postTitle }),
      weekday: (day) => format.date(new Date(MONDAY.getTime() + (day - 1) * 86_400_000), 'EEEE'),
    };

    return book.sheets(text);
  };
};

/** The menu's button: a card's icon in its header, or a page's labelled button. */
const ExportTrigger = ({ card, disabled }: { card?: string; disabled: boolean }) => {
  const t = useT();

  if (!card) {
    return (
      <DropdownMenu.Trigger render={<Button variant="outline" disabled={disabled} />}>
        <IconDownload />
        {t('Export')}
        <IconChevronDown className="text-muted-foreground" />
      </DropdownMenu.Trigger>
    );
  }

  const label = t('Export {{card}}', { card });

  return (
    <DropdownMenu.Trigger
      render={
        <Button
          variant="ghost"
          size="icon"
          className="-my-2 -mr-2 size-8"
          aria-label={label}
          title={label}
          disabled={disabled}
        />
      }
    >
      <IconDownload />
    </DropdownMenu.Trigger>
  );
};

/**
 * Downloads a report page as an Excel file or a PDF, or copies it, named and headed by the
 * report's title and the days it covers. `workbook` gathers what the page shows when asked,
 * fetching what it lacks.
 */
export const ExportButton = ({
  title,
  workbook,
  disabled = false,
  card,
  range,
  covers,
}: {
  /** The website and the report, as the file's name and its heading start. */
  title: string;
  workbook: () => Workbook | Promise<Workbook>;
  disabled?: boolean;
  /** A card's name: its export is an icon in its header, titled after the page's and the card. */
  card?: string;
  /** The days a card covers, when they are its own; else the page's. */
  range?: Range;
  /** What the heading says instead of days, for a list its filters narrow. */
  covers?: string;
}) => {
  const t = useT();
  const page = use(ExportTitle);
  const onError = useErrorToast();
  const sheetsOf = useSheetsOf(workbook);
  const days = usePeriodText(range);

  const heading: Heading = {
    title: card ? `${page} - ${card}` : title,
    period: covers ?? days,
  };

  const fileName = `${heading.title} ${heading.period}`;

  const run = useMutation({
    mutationFn: async (as: Format) => {
      if (as === 'excel') {
        const [{ default: writeXlsxFile }, sheets] = await Promise.all([
          import('write-excel-file/browser'),
          sheetsOf(),
        ]);

        await writeXlsxFile(sheets.map((sheet) => withHeading(sheet, heading))).toFile(
          `${fileName}.xlsx`,
        );

        return;
      }

      const sheets = await sheetsOf();

      if (as === 'pdf') {
        printHtml(sheetsAsHtml(sheets, heading), fileName);

        return;
      }

      await navigator.clipboard.writeText(sheetsAsText(sheets, heading));
      toast({ title: t('Copied: paste it into a spreadsheet') });
    },
    onError,
  });

  return (
    <DropdownMenu>
      <ExportTrigger card={card} disabled={disabled || run.isPending} />
      <DropdownMenu.Content align="end" className="min-w-48">
        <DropdownMenu.Item onClick={() => run.mutate('excel')}>
          <IconFileSpreadsheet />
          {t('Excel')}
        </DropdownMenu.Item>
        <DropdownMenu.Item onClick={() => run.mutate('pdf')}>
          <IconFileTypePdf />
          {t('PDF')}
        </DropdownMenu.Item>
        <DropdownMenu.Item onClick={() => run.mutate('copy')}>
          <IconCopy />
          {t('Copy')}
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu>
  );
};
