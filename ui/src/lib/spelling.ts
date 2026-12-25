/** A word where it stands in the page: a range over it, live only until the text next changes. */
export interface PlacedWord {
  word: string;
  range: StaticRange;
}

/** Words of two letters or more, all Cyrillic: the ones the API's Mongolian dictionary judges. */
const MONGOLIAN = /^[а-яёөү]+(?:-[а-яёөү]+)*$/iu;

/** Letters, marks and digits, joined by hyphens: `API-аас` and `3-р` are one word each. */
const WORD = /[\p{L}\p{M}\p{N}]+(?:-[\p{L}\p{M}\p{N}]+)*/gu;

/** A text's words the dictionary can judge, with where each starts and ends. */
export const mongolianWords = (text: string) =>
  [...text.matchAll(WORD)].flatMap((match) => {
    // Composed, as the dictionary has them: `й` may be typed as `и` and a breve.
    const word = match[0].normalize('NFC');

    return word.length > 1 && word.length <= 100 && MONGOLIAN.test(word)
      ? [{ word, start: match.index, end: match.index + match[0].length }]
      : [];
  });

/** Elements that style part of a word; any other starts a new run of text. */
const INLINE = new Set(['A', 'B', 'DEL', 'EM', 'I', 'MARK', 'S', 'SPAN', 'STRONG', 'U']);

/** Code, and what the editor draws itself, such as a mention: not the writer's words. */
const isSkipped = (element: Element) =>
  ['CODE', 'PRE', 'BUTTON', 'SELECT'].includes(element.tagName) ||
  element.getAttribute('contenteditable') === 'false';

/** The text of each line of writing as its text nodes, so a half-bold word stays one word. */
const textRuns = (root: Element) => {
  const runs: Text[][] = [[]];

  const visit = (parent: Element) => {
    for (const node of parent.childNodes) {
      if (node instanceof Text) runs.at(-1)?.push(node);
      else if (node instanceof Element) {
        const inline = INLINE.has(node.tagName) && !isSkipped(node);

        if (!inline) runs.push([]);

        if (!isSkipped(node)) visit(node);

        if (!inline) runs.push([]);
      }
    }
  };

  visit(root);

  return runs.filter((run) => run.length);
};

/** The text node and the offset in it where a run's character `at` is. */
const placeIn = (run: Text[], at: number, end: boolean) => {
  let start = 0;

  for (const node of run) {
    const next = start + node.length;

    if (at < next || (end && at === next)) return { node, offset: at - start };

    start = next;
  }

  return null;
};

/** Every Mongolian word under `root`, in order. */
export const placedWords = (root: Element): PlacedWord[] =>
  textRuns(root).flatMap((run) =>
    mongolianWords(run.map((node) => node.data).join('')).flatMap(({ word, start, end }) => {
      const from = placeIn(run, start, false);
      const to = placeIn(run, end, true);

      return from && to
        ? [
            {
              word,
              range: new StaticRange({
                startContainer: from.node,
                startOffset: from.offset,
                endContainer: to.node,
                endOffset: to.offset,
              }),
            },
          ]
        : [];
    }),
  );

/** A live copy of a word's range, to measure or read it. */
export const liveRange = ({ range }: PlacedWord) => {
  const live = document.createRange();

  live.setStart(range.startContainer, range.startOffset);
  live.setEnd(range.endContainer, range.endOffset);

  return live;
};

/**
 * Puts `text` in a word's place by changing the page's text, as a browser's own spell check does:
 * the editor reads the change as typing, so it saves, and undo brings the word back. A word
 * styled in parts takes its first part's style. Nothing when the text has changed since.
 */
export const replaceWord = (placed: PlacedWord, text: string) => {
  const { startContainer, startOffset, endContainer, endOffset } = placed.range;

  if (!startContainer.isConnected || !endContainer.isConnected) return;

  const live = liveRange(placed);

  if (live.toString().normalize('NFC') !== placed.word) return;

  if (startContainer instanceof Text && startContainer === endContainer) {
    startContainer.replaceData(startOffset, endOffset - startOffset, text);

    return;
  }

  const walker = document.createTreeWalker(live.commonAncestorContainer, NodeFilter.SHOW_TEXT);
  const parts: Text[] = [];

  while (walker.nextNode()) {
    const node = walker.currentNode;

    if (node instanceof Text && live.intersectsNode(node)) parts.push(node);
  }

  for (const node of parts) {
    const from = node === startContainer ? startOffset : 0;
    const to = node === endContainer ? endOffset : node.length;

    node.replaceData(from, to - from, node === startContainer ? text : '');
  }
};
