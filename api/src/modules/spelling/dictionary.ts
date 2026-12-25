import { Piscina } from 'piscina';
import { z } from 'zod';

/**
 * The Mongolian dictionary in one worker thread, started by the first check and kept: it adds
 * about 200 MB. `execArgv` is empty so the worker doesn't start telemetry of its own.
 */
const pool = new Piscina({
  filename: import.meta.resolve('#/modules/spelling/worker.ts'),
  minThreads: 0,
  maxThreads: 1,
  idleTimeout: Infinity,
  execArgv: [],
});

const Words = z.array(z.string());

/** Mongolian words of two letters or more. Latin names and numbers are not the dictionary's. */
const isMongolian = (word: string) => /^[а-яёөү]+(?:-[а-яёөү]+)*$/iu.test(word) && word.length > 1;

/** Which of the words the dictionary lacks, each once. */
export const misspelled = async (words: string[]) => {
  const checked = [...new Set(words)].filter(isMongolian);

  return checked.length ? Words.parse(await pool.run(checked, { name: 'misspelled' })) : [];
};

/** The nearest words to a misspelled one, best first. */
export const suggestions = async (word: string) =>
  isMongolian(word) ? Words.parse(await pool.run(word, { name: 'suggestions' })) : [];
