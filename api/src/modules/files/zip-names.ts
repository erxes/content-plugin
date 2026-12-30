/** What no file system, or no unzipper, takes in a name; and marks that show it back to front. */
const UNSAFE = /[\p{Cc}\\/:*?"<>|\u202A-\u202E\u2066-\u2069]/gu;

/** Names Windows keeps for devices, with any extension: it can't unpack a file called so. */
const DEVICE = /^(?:con|prn|aux|nul|(?:com|lpt)[\d¹²³]) *(?=\.|$)/iu;

/** Disks take names of 255 bytes; this leaves room for a number. A Mongolian letter is two. */
const MAX_BYTES = 200;

const EXTENSION = /(?<=.)\.[\p{L}\p{N}]{1,10}$/u;

const extensionOf = (name: string) => EXTENSION.exec(name)?.[0] ?? '';

/** The first `bytes` bytes of a name, with no letter cut in half. */
const cut = (name: string, bytes: number) =>
  new TextDecoder().decode(Buffer.from(name).subarray(0, bytes), { stream: true });

/** The name as any disk takes it: one path step, never `..`, its extension kept. */
export const safeName = (name: string) => {
  const clean = name
    .normalize('NFC')
    .replace(UNSAFE, '_')
    .trim()
    .replace(/[. ]+$/u, '')
    .replace(DEVICE, '_$&');

  const extension = extensionOf(clean);
  const stem = clean.slice(0, clean.length - extension.length);

  return `${cut(stem, MAX_BYTES - Buffer.byteLength(extension))}${extension}` || '_';
};

/** The name, with the original file's extension when a member renamed it without one. */
export const withExtension = (name: string, original: string) =>
  extensionOf(name) ? name : `${name}${extensionOf(original)}`;

/** Two paths are one on Windows and macOS when only the case of their letters differs. */
const keyOf = (path: string) => path.toLowerCase();

/**
 * Gives each file of one ZIP its path: a second `a.jpg` in a folder is `a (2).jpg`, and no file
 * takes the name of a folder beside it.
 */
export const zipPaths = (folders: string[][]) => {
  const taken = new Set(
    folders.flatMap((steps) => steps.map((_, index) => keyOf(steps.slice(0, index + 1).join('/')))),
  );

  /** The last number given for a name, so many files of one name don't each count from 1. */
  const numbers = new Map<string, number>();

  return (steps: string[], name: string) => {
    const extension = extensionOf(name);
    const stem = name.slice(0, name.length - extension.length);
    const plain = [...steps, name].join('/');
    let number = numbers.get(keyOf(plain)) ?? 1;
    let path = number === 1 ? plain : [...steps, `${stem} (${number})${extension}`].join('/');

    while (taken.has(keyOf(path))) {
      number += 1;
      path = [...steps, `${stem} (${number})${extension}`].join('/');
    }

    numbers.set(keyOf(plain), number);
    taken.add(keyOf(path));

    return path;
  };
};
