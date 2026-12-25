import { describe, expect, it } from 'vite-plus/test';
import type { Reports, SheetText, WriterReport } from '@/reports/reportSheets.ts';
import {
  auditWorkbook,
  healthWorkbook,
  overviewWorkbook,
  postsWorkbook,
  writersWorkbook,
  writerWorkbook,
} from '@/reports/workbooks.ts';

const published = new Date('2026-12-01T09:00:00Z');

/** `published` as the sheet writes it: the member's clock, read as UTC. */
const shown = new Date(published.getTime() - published.getTimezoneOffset() * 60_000);

/** A bar's day as the sheet writes it: midnight, read as UTC. */
const firstDay = new Date('2026-12-01T00:00:00Z');

const summary: Reports['summary'] = {
  created: 3,
  published: 2,
  views: 30,
  hoursToPublish: 4,
  trashed: 1,
  restored: 0,
  deleted: 1,
  drafts: 4,
  staleDrafts: 1,
  scheduled: 1,
  nextScheduledAt: published,
  previous: {
    created: 1,
    published: 1,
    views: 10,
    hoursToPublish: null,
    trashed: 0,
    restored: 0,
    deleted: 0,
  },
};

const shared: Omit<Reports, 'writers' | 'health' | 'auditLog'> = {
  viewsSince: null,
  summary,
  viewsSeries: { bucket: 'day', bars: [{ from: '2026-12-01', views: 30 }] },
  activity: { bucket: 'day', bars: [{ from: '2026-12-01', created: 3, published: 2 }] },
  statuses: [{ status: 'published', posts: 2 }],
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
  heatmap: [{ weekday: 2, hour: 9, posts: 2 }],
  categories: [
    { id: 'c1', name: 'Politics', published: 2, views: 30 },
    { id: null, name: null, published: 1, views: 0 },
  ],
};

const data: Reports = {
  ...shared,
  writers: [
    {
      authorKind: 'member',
      authorId: 'u1',
      authorName: null,
      created: 3,
      edited: 2,
      published: 2,
      drafts: 1,
      inReview: 1,
      scheduled: 0,
      trashed: 2,
      views: 30,
      averageWords: 640,
      topPost: { id: 'p1', title: 'Election', views: 20 },
    },
    {
      authorKind: 'website',
      authorId: null,
      authorName: 'Old desk',
      created: 0,
      edited: 0,
      published: 0,
      drafts: 3,
      inReview: 0,
      scheduled: 1,
      trashed: 0,
      views: 0,
      averageWords: 0,
      topPost: null,
    },
  ],
  auditLog: [],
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

const text: SheetText = {
  t: (line, values) =>
    Object.entries(values ?? {}).reduce(
      (words, [key, value]) => words.replace(`{{${key}}}`, value),
      line,
    ),
  writerName: (writer) => (writer.authorId === 'u1' ? 'Bold Bat' : (writer.authorName ?? '')),
  eventText: (kind, title) => `${kind}: ${title}`,
  weekday: (day) => ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][day - 1] ?? '',
};

const names = (sheets: ReturnType<ReturnType<typeof postsWorkbook>['sheets']>) =>
  sheets.map((sheet) => sheet.sheet);

describe('report workbooks', () => {
  it('exports the overview: figures, charts, and what comes up and waits', () => {
    const sheets = overviewWorkbook(data, {
      upcoming: [{ id: 'p9', title: 'Budget', event: 'publish', at: published }],
      attention: { drafts: 4, draftPages: 1, untranslated: [{ language: 'en', posts: 2 }] },
    }).sheets(text);

    expect(names(sheets)).toEqual([
      'Summary',
      'Post activity',
      'Views',
      'Posts by status',
      'Coming up this week',
      'Needs attention',
    ]);
    expect(sheets[0]?.data[0]?.[0]).toEqual({ value: 'Figure', fontWeight: 'bold' });
    expect(sheets[0]?.data[1]).toEqual(['Posts written', 3, 1]);
    expect(sheets[1]?.data[1]).toEqual([firstDay, 3, 2]);
    expect(sheets[3]?.data[1]).toEqual(['Published', 2]);
    expect(sheets[4]?.data[1]).toEqual(['Budget', 'Publishes', shown]);
    expect(sheets[5]?.data.slice(1)).toEqual([
      ['Draft posts', 4],
      ['Draft pages', 1],
      ['Published posts not in English', 2],
    ]);
  });

  it('exports the posts page, naming each writer and weekday', () => {
    const book = postsWorkbook(data);
    const sheets = book.sheets(text);

    expect(book.members).toEqual(['u1']);
    expect(names(sheets)).toEqual(['Most viewed posts', 'When posts go live', 'Categories']);
    expect(sheets[0]?.data[1]).toEqual(['Election', 'Bold Bat', shown, 20]);
    expect(sheets[1]?.data[2]?.[0]).toBe('Tue');
    expect(sheets[1]?.data[2]?.[10]).toBe(2);
    expect(sheets[1]?.data[2]?.at(-1)).toBe(2);
    expect(sheets[2]?.data.slice(1)).toEqual([
      ['Politics', 2, 30],
      ['No category', 1, 0],
    ]);
  });

  it('exports the leaderboard as ranked', () => {
    const sheets = writersWorkbook(data).sheets(text);

    expect(sheets[0]?.data.slice(1)).toEqual([
      [1, 'Bold Bat', 3, 2, 1, 0, 2, 1, 2, 30, 15, 640, 'Election', 20],
      [2, 'Old desk', 0, 0, 0, 1, 0, 3, 0, 0, 0, 0, null, null],
    ]);
  });

  it('exports content health: the counts, then the posts missing something', () => {
    const sheets = healthWorkbook(data).sheets(text);

    expect(sheets[0]?.data.slice(1, 4)).toEqual([
      ['Drafts untouched for 30 days', 1],
      ['Scheduled posts going live at the same time', 0],
      ['No thumbnail', 1],
    ]);
    expect(sheets[1]?.data.slice(1)).toEqual([
      ['Untitled', shown, 'No thumbnail, No category, No MN translation'],
    ]);
  });

  it('exports the audit log, saying how many events were left out', () => {
    const book = auditWorkbook(
      [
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
      { more: 5 },
    );

    expect(book.members).toEqual(['u1']);
    expect(book.sheets(text)[0]?.data.slice(1)).toEqual([
      [shown, 'Bold Bat', 'trashed: Election'],
      [shown, 'Automatic', 'deleted: Old'],
      [null, null, '5 older events left out'],
    ]);
  });

  it("exports a writer's report beside what the writers average", () => {
    const quality = {
      published: 2,
      noThumbnail: 1,
      noExcerpt: 0,
      noCategory: 0,
      averageWords: 640,
    };

    const report: WriterReport = {
      ...shared,
      rank: 1,
      writers: 3,
      desk: { published: 1, views: 12, averageWords: 500 },
      deskPublished: [0.5],
      quality: { theirs: quality, desk: { ...quality, averageWords: 500 } },
      history: [{ kind: 'saved', postId: 'p1', title: 'Election', at: published }],
      openDrafts: [{ id: 'p4', title: '', updatedAt: published, idleDays: 3 }],
    };

    const sheets = writerWorkbook(report).sheets(text);

    expect(names(sheets)).toEqual([
      'Summary',
      'Post activity',
      'Views',
      'Posts by status',
      'Quality',
      'Most viewed posts',
      'When posts go live',
      'Categories',
      'Activity',
      'Open drafts',
    ]);
    expect(sheets[0]?.data[2]).toEqual(['Posts published', 2, 1, 1]);
    expect(sheets[1]?.data[1]).toEqual([firstDay, 3, 2, 0.5]);
    expect(sheets[5]?.data[1]).toEqual(['Election', shown, 20]);
    expect(sheets[8]?.data[1]).toEqual([shown, 'saved: Election']);
    expect(sheets[9]?.data[1]).toEqual(['Untitled', shown, 3]);
  });
});
