const IMG_SRC = /<img\b[^>]*?\ssrc\s*=\s*["']([^"']+)["']/giu;

/** The core file an image address names (`…/files/<id>/download`), as the API reads it. */
const CORE_FILE = /\/files\/([A-Za-z0-9_-]{1,100})\/download(?:[?#]|$)/u;

/** The core file an image address names, if it names one. */
export const coreFileIdOf = (url: string) => CORE_FILE.exec(url)?.[1];

interface Shown {
  fileId: string;
  src: string;
}

/**
 * The core files the post shows in its body, its galleries among them, then in a gallery saved on
 * the record before, each once. An image from elsewhere can't take the watermark, so isn't here.
 */
export const imagesIn = (html: string, gallery: { url: string }[]): Shown[] => {
  const shown = new Map<string, string>();

  const srcs = [
    ...[...html.matchAll(IMG_SRC)].map((match) => match[1] ?? ''),
    ...gallery.map((image) => image.url),
  ];

  for (const src of srcs) {
    const fileId = coreFileIdOf(src);

    if (fileId && !shown.has(fileId)) shown.set(fileId, src);
  }

  return [...shown].map(([fileId, src]) => ({ fileId, src }));
};
