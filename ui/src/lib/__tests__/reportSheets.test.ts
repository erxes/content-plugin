import { describe, expect, it } from 'vite-plus/test';
import { reportSheets, type Reports } from '@/reports/reportSheets.ts';

const published = new Date('2026-12-01T09:00:00Z');

const data: Reports = {
  viewsSince: null,
  writers: [
    {
      authorKind: 'member',
      authorId: 'u1',
      authorName: null,
      published: 2,
      drafts: 1,
      views: 30,
      topPost: { id: 'p1', title: 'Election', views: 20 },
    },
    {
      authorKind: 'website',
      authorId: null,
      authorName: 'Old desk',
      published: 0,
      drafts: 3,
      views: 0,
      topPost: null,
    },
  ],
  categories: [
    { id: 'c1', name: 'Politics', published: 2, views: 30 },
    { id: null, name: null, published: 1, views: 0 },
  ],
  health: {
    counts: {
      thumbnail: 1,
      category: 1,
      excerpt: 0,
      seoDescription: 0,
      author: 0,
      translations: [{ language: 'mn', posts: 1 }],
    },
    posts: [
      {
        id: 'p2',
        title: '',
        publishedAt: published,
        gaps: ['thumbnail', 'category'],
        untranslated: ['mn'],
      },
    ],
  },
};

describe('reportSheets', () => {
  it('writes each report as a sheet with a bold header, in the given words', () => {
    const sheets = reportSheets(data, {
      t: (text, values) =>
        Object.entries(values ?? {}).reduce(
          (line, [key, value]) => line.replace(`{{${key}}}`, value),
          text,
        ),
      writerName: (writer) => (writer.authorId === 'u1' ? 'Bold Bat' : (writer.authorName ?? '')),
    });

    expect(sheets.map((sheet) => sheet.sheet)).toEqual(['Writers', 'Categories', 'Content health']);
    expect(sheets[0]?.data[0]?.[0]).toEqual({ value: 'Writer', fontWeight: 'bold' });
    expect(sheets[0]?.data.slice(1)).toEqual([
      ['Bold Bat', 2, 1, 30, 'Election', 20],
      ['Old desk', 0, 3, 0, null, null],
    ]);
    expect(sheets[1]?.data.slice(1)).toEqual([
      ['Politics', 2, 30],
      ['No category', 1, 0],
    ]);
    expect(sheets[2]?.data.slice(1)).toEqual([
      ['Untitled', published, 'No thumbnail, No category, No MN translation'],
    ]);
  });
});
