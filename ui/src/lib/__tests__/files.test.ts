import { describe, expect, it } from 'vite-plus/test';
import { accepts, fileKind, fileSize, filesOf, oneFile, type Place, placed } from '~/lib/files.ts';

const photo = { url: '/core/v1/files/f1/download', name: 'cover.webp', type: 'image/webp' };

describe('files', () => {
  it('reads sizes the way people do', () => {
    expect(fileSize(512)).toBe('512 B');
    expect(fileSize(2.4 * 1024 * 1024)).toBe('2.4 MB');
    expect(fileSize(840 * 1024)).toBe('840 KB');
  });

  it('takes the files a field accepts, by type or by extension', () => {
    expect(accepts({ name: 'a.png', type: 'image/png' }, 'image/*')).toBe(true);
    expect(accepts({ name: 'a.mp3', type: 'audio/mpeg' }, 'image/*')).toBe(false);
    expect(accepts({ name: 'Report.PDF', type: '' }, 'image/*, .pdf')).toBe(true);
    expect(accepts({ name: 'a.zip', type: 'application/zip' })).toBe(true);
  });

  it('names the kind of each file for its icon', () => {
    expect(fileKind(photo)).toBe('image');
    expect(fileKind({ name: 'talk.mp3', type: 'audio/mpeg' })).toBe('audio');
    expect(fileKind({ name: 'menu.pdf', type: '' })).toBe('pdf');
    expect(fileKind({ name: 'data.csv', type: 'text/csv' })).toBe('file');
  });

  it('reads a form value as files, and anything else as none', () => {
    expect(oneFile(photo)).toEqual(photo);
    expect(oneFile('')).toBeNull();
    expect(filesOf([photo, { url: 1 }])).toEqual([]);
    expect(filesOf([photo])).toEqual([photo]);
  });

  it('puts each upload where it was picked, whatever order they finish in', () => {
    const places = new Map<string, Place>([
      ['a', [1, 0]],
      ['b', [1, 1]],
      ['c', [1, 2]],
      ['d', [2, 0]],
    ]);

    const add = (files: string[], file: string) =>
      placed(files, file, places.get(file) ?? [0, 0], (each) => places.get(each));

    // `saved` was there before; c, b and a, picked together, finish in reverse; d comes later.
    const files = ['c', 'b', 'd', 'a'].reduce(add, ['saved']);

    expect(files).toEqual(['saved', 'a', 'b', 'c', 'd']);
  });
});
