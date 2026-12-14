import { diffArrays } from 'diff';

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

/** Marks an image among a post's words: this private-use character, then the image's address. */
const IMAGE = '\u{E000}';

/**
 * A post's HTML as the words a reader sees, a line per paragraph, heading or list item, and each
 * image as `IMAGE` and its address on a line of its own.
 */
export const plainText = (html: string) =>
  html
    .replace(/<img\b[^>]*?\bsrc="([^"]*)"[^>]*>/giu, (_tag, src: string) => `\n${IMAGE}${src}\n`)
    .replace(/<br\s*\/?>/giu, '\n')
    .replace(/<\/(?:p|div|h[1-6]|li|blockquote|tr|figcaption|pre)>/giu, '\n')
    .replace(/<[^>]*>/gu, '')
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/giu, entity)
    .replace(/[ \t]+/gu, ' ')
    .replace(/ *\n */gu, '\n')
    .replace(/\n{2,}/gu, '\n')
    .trim();

/** An image's mark and address, a run of spaces, a word, or one other character. */
const TOKEN = new RegExp(`${IMAGE}\\S*|\\s+|[\\p{L}\\p{M}\\p{N}_]+|[^\\s${IMAGE}]`, 'gu');

export interface TextChange {
  /** The words, or an image's address. */
  value: string;
  image: boolean;
  kind: 'same' | 'added' | 'removed';
  /** Where it starts among all the parts, which also tells parts apart. */
  at: number;
}

/** What changed from `before` to `after` (`plainText`), word by word and image by image. */
export const textChanges = (before: string, after: string): TextChange[] => {
  const changes: TextChange[] = [];
  let at = 0;

  for (const part of diffArrays(before.match(TOKEN) ?? [], after.match(TOKEN) ?? [])) {
    const kind = part.added ? 'added' : part.removed ? 'removed' : 'same';

    for (const token of part.value) {
      const image = token.startsWith(IMAGE);
      const last = changes.at(-1);

      if (!image && last && !last.image && last.kind === kind) last.value += token;
      else changes.push({ value: image ? token.slice(IMAGE.length) : token, image, kind, at });

      at += token.length;
    }
  }

  return changes;
};
