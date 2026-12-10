import { diffWords } from 'diff';

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

const entity = (match: string, name: string) => {
  if (name.startsWith('#x')) return String.fromCodePoint(Number.parseInt(name.slice(2), 16));

  if (name.startsWith('#')) return String.fromCodePoint(Number(name.slice(1)));

  return ENTITIES[name] ?? match;
};

/** A post's HTML as the words a reader sees, a line per paragraph, heading or list item. */
export const plainText = (html: string) =>
  html
    .replace(/<br\s*\/?>/giu, '\n')
    .replace(/<\/(?:p|div|h[1-6]|li|blockquote|tr|figcaption|pre)>/giu, '\n')
    .replace(/<[^>]*>/gu, '')
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/giu, entity)
    .replace(/[ \t]+/gu, ' ')
    .replace(/ *\n */gu, '\n')
    .replace(/\n{2,}/gu, '\n')
    .trim();

export interface TextChange {
  value: string;
  kind: 'same' | 'added' | 'removed';
  /** Where it starts among all the parts, which also tells parts apart. */
  at: number;
}

/** What changed from `before` to `after`, word by word. */
export const textChanges = (before: string, after: string): TextChange[] => {
  let at = 0;

  return diffWords(before, after).map((part) => {
    const change: TextChange = {
      value: part.value,
      kind: part.added ? 'added' : part.removed ? 'removed' : 'same',
      at,
    };

    at += part.value.length;

    return change;
  });
};
