import { z } from 'zod';
import type { Attachment } from './types.ts';

/** An attachment in a form's values, checked as the API checks it. */
export const AttachmentSchema: z.ZodType<Attachment, Attachment> = z.object({
  url: z.string(),
  name: z.string(),
  type: z.string(),
  size: z.number().optional(),
  duration: z.number().optional(),
  alt: z.string().optional(),
  caption: z.string().optional(),
  credit: z.string().optional(),
});

const UNITS = ['B', 'KB', 'MB', 'GB'] as const;

/** A file's size the way people read it: `840 KB`, `2.4 MB`. */
export const fileSize = (bytes: number) => {
  let value = bytes;
  let unit = 0;

  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }

  const shown = unit === 0 || value >= 10 ? Math.round(value) : Math.round(value * 10) / 10;

  return `${shown} ${UNITS[unit]}`;
};

/** Whether a dropped file fits an `accept` list such as `image/*` or `audio/*,.pdf`. */
export const accepts = (file: Pick<File, 'name' | 'type'>, accept?: string) => {
  if (!accept) return true;

  return accept
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .some((item) =>
      item.startsWith('.')
        ? file.name.toLowerCase().endsWith(item)
        : item.endsWith('/*')
          ? file.type.startsWith(item.slice(0, -1))
          : file.type === item,
    );
};

/** What kind of file it is, for its icon. */
export const fileKind = (file: Pick<Attachment, 'name' | 'type'>) => {
  if (file.type.startsWith('image/')) return 'image';

  if (file.type.startsWith('video/')) return 'video';

  if (file.type.startsWith('audio/')) return 'audio';

  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) return 'pdf';

  return 'file';
};

const Files = z.array(AttachmentSchema);

/** A form value as one file, or none. */
export const oneFile = (value: unknown) => {
  const parsed = AttachmentSchema.safeParse(value);

  return parsed.success ? parsed.data : null;
};

/** A form value as a list of files. */
export const filesOf = (value: unknown) => {
  const parsed = Files.safeParse(value);

  return parsed.success ? parsed.data : [];
};

/** Where a file stood when picked: the pick's number, then its place among the files picked with it. */
export type Place = readonly [pick: number, index: number];

const isAfter = (a: Place, b: Place) => a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]);

/**
 * The files with `file` added at its place: after the files kept before and those picked before
 * it, whatever order their uploads finished in. `placeOf` gives an added file's place.
 */
export const placed = <T>(
  files: T[],
  file: T,
  place: Place,
  placeOf: (file: T) => Place | undefined,
) => {
  const at = files.findIndex((each) => {
    const other = placeOf(each);

    return other !== undefined && isAfter(other, place);
  });

  return at === -1 ? [...files, file] : files.toSpliced(at, 0, file);
};
