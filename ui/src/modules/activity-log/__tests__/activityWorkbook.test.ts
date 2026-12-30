import { describe, expect, it } from 'vite-plus/test';
import type { ActivityRow } from '@/activity-log/activityText.ts';
import { activityWorkbook } from '@/activity-log/activityWorkbook.ts';
import type { SheetText } from '@/reports/reportSheets.ts';

const at = new Date('2026-12-01T09:00:00Z');

const entry = (given: Partial<ActivityRow>): ActivityRow => ({
  id: 'a1',
  websiteId: 'w1',
  objectType: 'post',
  objectId: 'p1',
  objectName: 'Budget',
  action: 'changed',
  field: null,
  before: null,
  after: null,
  userId: 'u1',
  at,
  details: {},
  ...given,
});

const text: SheetText = {
  t: (line, values) =>
    Object.entries(values ?? {}).reduce(
      (words, [key, value]) => words.replace(`{{${key}}}`, value),
      line,
    ),
  writerName: () => '',
  memberName: (id) => (id === 'u1' ? 'Bold Bat' : undefined),
  eventText: () => '',
  weekday: String,
};

/** Who, what happened, the name, the type and the change of each line of the exported log. */
const linesOf = (items: ActivityRow[], names: Record<string, string> = {}, totalCount = 0) =>
  activityWorkbook({ items, names, totalCount, dateTime: (value) => `at ${value}` })
    .sheets(text)[0]
    ?.data.slice(1)
    .map((row) => row.slice(1));

describe('the exported activity log', () => {
  it('says each field’s value before and after, by the names of what it points at', () => {
    const names = { c1: 'Politics', c2: 'Sport' };

    const changes = [
      entry({ field: 'title', before: 'Vote', after: 'Budget' }),
      entry({ field: 'categoryIds', before: ['c1', 'gone'], after: ['c2'] }),
      entry({ field: 'featured', before: false, after: true }),
      entry({ field: 'scheduledAt', before: null, after: '2026-12-02' }),
      entry({ field: 'content' }),
    ];

    expect(linesOf(changes, names)?.map((row) => row[4])).toEqual([
      'Title: Vote → Budget',
      'Categories: Politics, Deleted → Sport',
      'Featured: Off → On',
      'Publish time: — → at 2026-12-02',
      'Content',
    ]);
  });

  it('names only the field when a value is someone the team does not have', () => {
    const [team, customer] =
      linesOf([
        entry({ field: 'authorId', before: null, after: 'u1' }),
        entry({ field: 'authorId', before: 'u1', after: 'customer' }),
      ]) ?? [];

    expect(team?.[4]).toBe('Author: — → Bold Bat');
    expect(customer?.[4]).toBe('Author');
  });

  it('says what happened to each type of record, and who did it', () => {
    const lines = linesOf([
      entry({
        objectType: 'website',
        objectName: 'News',
        action: 'language_added',
        details: { language: 'mn' },
      }),
      entry({
        objectType: 'page',
        objectName: 'Home',
        field: 'blocks',
        details: { added: '1', removed: '0', changed: '2' },
      }),
      entry({
        objectType: 'member',
        objectId: 'u1',
        objectName: '',
        field: 'role',
        before: null,
        after: 'Editor',
      }),
      entry({ action: 'slug_changed', details: { from: 'vote', to: 'budget' } }),
      entry({ action: 'deleted', userId: null }),
    ]);

    expect(lines).toEqual([
      ['Bold Bat', 'Language added', 'News', 'Website', 'Mongolian'],
      ['Bold Bat', 'Changed', 'Home', 'Page', 'Blocks: 1 added, 0 removed, 2 changed'],
      ['Bold Bat', 'Changed', 'Bold Bat', 'Member', 'Role: — → Editor'],
      ['Bold Bat', 'Address changed', 'Budget', 'Post', 'Address: vote → budget'],
      ['Automatic', 'Deleted forever', 'Budget', 'Post', ''],
    ]);
  });

  it('says how many older entries were left out', () => {
    expect(linesOf([entry({ action: 'created' })], {}, 6)?.at(-1)).toEqual([
      null,
      null,
      '5 older events left out',
    ]);
  });
});
