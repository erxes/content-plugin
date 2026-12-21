import { formatter } from 'erxes-ui';

/** The months as a Mongolian dateline writes them, January first. */
const MONGOLIAN_MONTHS = [
  'нэгдүгээр',
  'хоёрдугаар',
  'гуравдугаар',
  'дөрөвдүгээр',
  'тавдугаар',
  'зургаадугаар',
  'долдугаар',
  'наймдугаар',
  'есдүгээр',
  'аравдугаар',
  'арваннэгдүгээр',
  'арванхоёрдугаар',
] as const;

/**
 * A day as a dateline writes it in `language`: Mongolian in words, as a news agency does
 * (`2026 оны арванхоёрдугаар сарын 10`), other languages as their long date.
 */
const datelineDate = (day: Date, language: string) =>
  language.split('-')[0] === 'mn'
    ? `${day.getFullYear()} оны ${MONGOLIAN_MONTHS[day.getMonth()] ?? ''} сарын ${day.getDate()}`
    : formatter(language).date(day, 'MMMM d, yyyy');

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };

/**
 * The paragraph a new post's text starts with, in bold: the website's dateline with `{date}` written as
 * `day` in `language`, such as `Улаанбаатар, 2026 оны арванхоёрдугаар сарын 10 /МОНЦАМЭ/.`;
 * empty when the website has none.
 */
export const datelineHtml = (template: string, language: string, day = new Date()) => {
  const line = template.trim().replaceAll('{date}', datelineDate(day, language));

  return line
    ? `<p><strong>${line.replaceAll(/[&<>]/gu, (char) => ESCAPES[char] ?? char)}</strong></p>`
    : '';
};
