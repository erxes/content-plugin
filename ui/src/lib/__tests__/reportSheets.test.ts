import { describe, expect, it } from 'vite-plus/test';
import { reportSheets, type SheetData } from '@/reports/reportSheets.ts';

const published = new Date('2026-12-01T09:00:00Z');

const data: SheetData = {
  writers: [
    {
      authorKind: 'member',
      authorId: 'u1',
      authorName: null,
      created: 3,
      published: 2,
      drafts: 1,
      views: 30,
      averageWords: 640,
      topPost: { id: 'p1', title: 'Election', views: 20 },
    },
    {
      authorKind: 'website',
      authorId: null,
      authorName: 'Old desk',
      created: 0,
      published: 0,
      drafts: 3,
      views: 0,
      averageWords: 0,
      topPost: null,
    },
  ],
  topPosts: [
    {
      id: 'p1',
      title: 'Election',
      publishedAt: published,
      authorKind: 'member',
      authorId: 'u1',
      authorName: null,
      views: 20,
      trend: [0, 20],
    },
  ],
  auditLog: [
    {
      id: 'e1',
      websiteId: 'w1',
      postId: 'p1',
      postTitle: 'Election',
      kind: 'trashed',
      userId: 'u1',
      at: published,
      details: {},
    },
    {
      id: 'e2',
      websiteId: 'w1',
      postId: 'p3',
      postTitle: 'Old',
      kind: 'deleted',
      userId: null,
      at: published,
      details: {},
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
      sameSlot: 0,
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
      eventText: (entry) => `${entry.kind}: ${entry.postTitle}`,
    });

    expect(sheets.map((sheet) => sheet.sheet)).toEqual([
      'Writers',
      'Most viewed posts',
      'Categories',
      'Content health',
      'Audit log',
    ]);
    expect(sheets[0]?.data[0]?.[0]).toEqual({ value: 'Writer', fontWeight: 'bold' });
    expect(sheets[0]?.data.slice(1)).toEqual([
      ['Bold Bat', 3, 2, 1, 30, 640, 'Election', 20],
      ['Old desk', 0, 0, 3, 0, 0, null, null],
    ]);
    expect(sheets[1]?.data.slice(1)).toEqual([['Election', 'Bold Bat', 20]]);
    expect(sheets[2]?.data.slice(1)).toEqual([
      ['Politics', 2, 30],
      ['No category', 1, 0],
    ]);
    expect(sheets[3]?.data.slice(1)).toEqual([
      ['Untitled', published, 'No thumbnail, No category, No MN translation'],
    ]);
    expect(sheets[4]?.data.slice(1)).toEqual([
      [published, 'Bold Bat', 'trashed: Election'],
      [published, 'Automatic', 'deleted: Old'],
    ]);
  });
});
