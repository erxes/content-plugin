import { liveRange, type PlacedWord, placedWords } from './spelling.ts';

/** The name `::highlight()` in `styles.css` draws. */
const HIGHLIGHT = 'content-spelling';

/** How long the writer pauses before new words are checked, in milliseconds. */
const PAUSE = 500;

/** What the API takes in one check. */
const BATCH = 2000;

/** Browsers without the Custom Highlight API can't underline text without changing it. */
export const canUnderline = () => 'highlights' in CSS && typeof Highlight === 'function';

/** One for the page: every editor on it adds its own words. */
const pageHighlight = () => {
  const existing = CSS.highlights.get(HIGHLIGHT);

  if (existing) return existing;

  const added = new Highlight();

  CSS.highlights.set(HIGHLIGHT, added);

  return added;
};

/** The caret, when nothing is selected. */
const caret = () => {
  const selection = document.getSelection();

  return selection?.isCollapsed && selection.anchorNode
    ? { node: selection.anchorNode, offset: selection.anchorOffset }
    : null;
};

/** The word being typed is not judged until the caret leaves it. */
const createTyping = () => {
  let at: ReturnType<typeof caret> = null;
  // The browser moves the caret a little after it changes the text.
  let moving = false;

  return {
    typed: () => {
      moving = true;
    },
    /** The caret is where typing left it. */
    settle: () => {
      if (moving) at = caret();

      moving = false;
    },
    /** Whether the caret moved with no typing, which ends the word. */
    left: () => {
      const now = caret();

      if (moving || !at || (now?.node === at.node && now.offset === at.offset)) return false;

      at = null;

      return true;
    },
    /** Whether typing stopped at this word's end. */
    holds: ({ range }: PlacedWord) =>
      at !== null && at.node === range.endContainer && at.offset === range.endOffset,
  };
};

/** What the API said of each word, asked for once. */
const createVerdicts = (ask: (words: string[]) => void) => {
  const verdicts = new Map<string, boolean>();
  const asked = new Set<string>();

  const askAll = (words: string[]) => {
    for (let from = 0; from < words.length; from += BATCH) {
      const batch = words.slice(from, from + BATCH);

      for (const word of batch) asked.add(word);

      ask(batch);
    }
  };

  return {
    isWrong: (word: string) => verdicts.get(word) === true,
    askNew: (words: string[]) =>
      askAll([...new Set(words)].filter((word) => !verdicts.has(word) && !asked.has(word))),
    /** The website's own words changed: asks again for the ones marked wrong. */
    recheck: () =>
      askAll([...verdicts].flatMap(([word, misspelled]) => (misspelled ? [word] : []))),
    learn: (checked: string[], misspelled: string[]) => {
      const wrong = new Set(misspelled);

      for (const word of checked) {
        verdicts.set(word, wrong.has(word));
        asked.delete(word);
      }
    },
    /** The check failed: the next pause in typing asks for these words again. */
    forget: (failed: string[]) => {
      for (const word of failed) asked.delete(word);
    },
  };
};

/** The page's one highlight, holding the words this editor has wrong. */
const createMarks = () => {
  const highlight = pageHighlight();
  let marked: PlacedWord[] = [];

  const clear = () => {
    for (const { range } of marked) highlight.delete(range);

    marked = [];
  };

  return {
    clear,
    draw: (words: PlacedWord[]) => {
      clear();
      marked = words;

      for (const { range } of marked) highlight.add(range);
    },
    /** The underlined word at a point of the window, if any. */
    at: (x: number, y: number) =>
      marked.find((placed) =>
        [...liveRange(placed).getClientRects()].some(
          (box) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom,
        ),
      ),
  };
};

/**
 * Underlines the misspelled words of the editor in `host`, by drawing over the page: the text
 * and the saved HTML never change. It asks for new words (`ask`) when typing pauses, and the
 * answer comes back through `learn`.
 */
export const createSpellChecker = (host: HTMLElement, ask: (words: string[]) => void) => {
  const marks = createMarks();
  const typing = createTyping();
  const verdicts = createVerdicts(ask);
  let frame = 0;
  let pause = 0;

  const editor = () => host.querySelector<HTMLElement>('.ProseMirror[contenteditable="true"]');

  const words = () => {
    const element = editor();

    if (!element) return [];

    // The browser's own check would mark Mongolian words by another Cyrillic dictionary.
    if (element.spellcheck) element.spellcheck = false;

    return placedWords(element);
  };

  const drawSoon = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      typing.settle();
      marks.draw(words().filter((at) => verdicts.isWrong(at.word) && !typing.holds(at)));
    });
  };

  const askSoon = () => {
    window.clearTimeout(pause);
    pause = window.setTimeout(() => verdicts.askNew(words().map(({ word }) => word)), PAUSE);
  };

  const observer = new MutationObserver(() => {
    typing.typed();
    drawSoon();
    askSoon();
  });

  const onSelectionChange = () => {
    if (typing.left()) drawSoon();
  };

  observer.observe(host, { childList: true, characterData: true, subtree: true });
  document.addEventListener('selectionchange', onSelectionChange);
  askSoon();

  return {
    editor,
    wordAt: marks.at,
    recheck: verdicts.recheck,
    forget: verdicts.forget,
    learn: (checked: string[], misspelled: string[]) => {
      verdicts.learn(checked, misspelled);
      drawSoon();
    },
    destroy: () => {
      observer.disconnect();
      document.removeEventListener('selectionchange', onSelectionChange);
      cancelAnimationFrame(frame);
      window.clearTimeout(pause);
      marks.clear();
    },
  };
};

export type SpellChecker = ReturnType<typeof createSpellChecker>;
