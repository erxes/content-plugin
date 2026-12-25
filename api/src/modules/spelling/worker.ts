import dictionary from 'dictionary-mn';
import { createHunspellFromStrings } from 'hunspell-wasm';
import { STARTER_WORDS } from './starter-words.ts';

// Runs in a worker thread (`dictionary.ts`): loading takes about 0.4 s and one word's suggestions
// up to 0.7 s, which would hold up every other request.

const utf8 = new TextDecoder();

const hunspell = await createHunspellFromStrings(
  utf8.decode(dictionary.aff),
  `${utf8.decode(dictionary.dic)}\n${STARTER_WORDS.join('\n')}\n`,
);

/** The words the dictionary and the starter words lack. */
export const misspelled = (words: string[]) => words.filter((word) => !hunspell.testSpelling(word));

/** The nearest words, best first. */
export const suggestions = (word: string) => hunspell.getSpellingSuggestions(word);
