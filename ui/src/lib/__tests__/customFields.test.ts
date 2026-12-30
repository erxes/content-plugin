import { describe, expect, it } from 'vite-plus/test';
import {
  customChange,
  customFieldsDataOf,
  customProblems,
  type Field,
  groupFields,
  groupsFor,
  languageValues,
  pickedDays,
  rangeOf,
  sameValues,
} from '~/lib/customFields.ts';
import type { RuleParam } from '~/lib/fieldGroupRules.ts';
import type { FieldGroup } from '~/lib/fieldGroups.ts';

const field = (id: string, type: Field['type'], extra: Partial<Field> = {}): Field => ({
  id,
  label: id,
  code: id,
  type,
  description: '',
  isRequired: false,
  options: [],
  fields: [],
  ...extra,
});

const group = (id: string, extra: Partial<FieldGroup>): FieldGroup => ({
  id,
  websiteId: 'w1',
  parentId: null,
  label: id,
  code: id,
  order: 0,
  rules: [],
  fields: [field(`${id}-f`, 'text')],
  createdAt: new Date(0),
  updatedAt: new Date(0),
  ...extra,
});

const is = (param: RuleParam, value: string) => ({ param, operator: 'is' as const, value });

const image = (name: string) => ({ url: `/core/v1/files/${name}/download`, name, type: '' });

describe('custom fields', () => {
  it('sends no values when no field shows, so a save keeps the ones the member may not see', () => {
    const saved = [{ field: 'venue', value: 'Main hall' }];

    expect(customChange(saved, [], {})).toEqual({});
    expect(customChange(saved, [field('venue', 'text')], { venue: '' })).toEqual({
      customFieldsData: [],
    });
  });

  it('shows a group where the website API does', () => {
    const groups = [
      group('posts', { rules: [[is('postType', 'post')]] }),
      group('events', { rules: [[is('postType', 'type-event')]] }),
      group('news', { rules: [[is('postCategory', 'cat-news')], [is('category', 'cat-news')]] }),
      group('others', {
        rules: [
          [is('postType', 'post'), { param: 'postCategory', operator: 'isNot', value: 'cat-news' }],
        ],
      }),
      group('team', { rules: [[is('pageParent', 'pg1')]] }),
      group('about', { rules: [[is('page', 'pg1')]] }),
      group('kinds', { rules: [[is('categoryParent', 'cat-news')]] }),
      group('empty', { rules: [[is('postType', 'post')]], fields: [] }),
    ];

    const ids = (owner: Parameters<typeof groupsFor>[1]) =>
      groupsFor(groups, owner).map((each) => each.id);

    expect(ids({ kind: 'post', type: 'post', categoryIds: ['cat-news'] })).toEqual([
      'posts',
      'news',
    ]);
    expect(ids({ kind: 'post', type: 'post', categoryIds: [] })).toEqual(['posts', 'others']);
    expect(ids({ kind: 'post', type: 'type-event', categoryIds: [] })).toEqual(['events']);
    expect(ids({ kind: 'page', id: 'pg1', parentId: null })).toEqual(['about']);
    expect(ids({ kind: 'page', id: 'pg2', parentId: 'pg1' })).toEqual(['team']);
    expect(ids({ kind: 'category', id: 'cat-news', parentId: null })).toEqual(['news']);
    expect(ids({ kind: 'category', id: 'cat-goals', parentId: 'cat-news' })).toEqual(['kinds']);
  });

  it('saves values as their types are read, leaves empty ones out and keeps hidden ones', () => {
    const shown = [
      field('n', 'number'),
      field('b', 'boolean'),
      field('m', 'multiselect'),
      field('t', 'text'),
    ];

    const data = customFieldsDataOf(
      [
        { field: 'hidden', value: 'kept' },
        { field: 't', value: 'old' },
      ],
      shown,
      { n: ' 42.5 ', b: false, m: ['a', 'b'], t: '   ' },
    );

    expect(data).toEqual([
      { field: 'hidden', value: 'kept' },
      { field: 'n', value: 42.5 },
      { field: 'm', value: ['a', 'b'] },
    ]);
  });

  it('saves a spreadsheet without its empty rows and columns at the end, and products as ids', () => {
    const shown = [
      field('sheet', 'spreadsheet'),
      field('picks', 'products'),
      field('none', 'spreadsheet'),
    ];

    expect(
      customFieldsDataOf([], shown, {
        sheet: [
          ['Size', 'Price', ''],
          ['S', '10', ''],
          ['', '', ''],
        ],
        picks: ['p1', 'p2'],
        none: [
          ['', ''],
          [' ', ''],
        ],
      }),
    ).toEqual([
      {
        field: 'sheet',
        value: [
          ['Size', 'Price'],
          ['S', '10'],
        ],
      },
      { field: 'picks', value: ['p1', 'p2'] },
    ]);
  });

  it('saves a date and time as an ISO timestamp from the local time, and a date as its day', () => {
    const shown = [field('at', 'datetime'), field('day', 'date'), field('bad', 'datetime')];

    expect(
      customFieldsDataOf([], shown, { at: '2026-12-31T22:30', day: '2026-12-31', bad: 'soon' }),
    ).toEqual([
      { field: 'at', value: new Date('2026-12-31T22:30').toISOString() },
      { field: 'day', value: '2026-12-31' },
    ]);
    expect(
      sameValues(
        shown,
        { at: '2026-12-31T22:30' },
        { at: new Date('2026-12-31T22:30').toISOString() },
      ),
    ).toBe(true);
  });

  it('saves a date range as its days, a phone without spaces and a gallery in its order', () => {
    const shown = [
      field('runs', 'daterange'),
      field('one', 'daterange'),
      field('tel', 'phone'),
      field('pics', 'gallery'),
      field('none', 'gallery'),
    ];

    expect(
      customFieldsDataOf([], shown, {
        runs: { from: '2026-12-29', to: '2027-01-02' },
        one: { from: '2026-12-31' },
        tel: '+976 9911-2233',
        pics: [image('b'), image('a')],
        none: [],
      }),
    ).toEqual([
      { field: 'runs', value: { from: '2026-12-29', to: '2027-01-02' } },
      { field: 'one', value: { from: '2026-12-31', to: '2026-12-31' } },
      { field: 'tel', value: '+97699112233' },
      { field: 'pics', value: [image('b'), image('a')] },
    ]);
  });

  it('keeps a range open while its end is picked, and reads anything else as none', () => {
    expect(rangeOf({ from: '2027-01-02', to: '2026-12-29' })).toEqual({
      from: '2026-12-29',
      to: '2027-01-02',
    });
    expect(pickedDays({ from: '2026-12-28' })).toEqual({ from: '2026-12-28' });
    expect(rangeOf({ from: 'soon' })).toBeNull();
    expect(rangeOf('2026-12-31')).toBeNull();
  });

  it("starts another language from the default's values until it has its own", () => {
    const base = [{ field: 'f', value: 'default' }];

    expect(languageValues([], base)).toEqual({ f: 'default' });
    expect(languageValues([{ field: 'f', value: 'own' }], base)).toEqual({ f: 'own' });
  });

  it('tells untouched values from changed ones, as the API would store them', () => {
    const shown = [field('n', 'number'), field('t', 'text')];

    expect(sameValues(shown, { n: '7', t: 'a' }, { n: 7, t: 'a' })).toBe(true);
    expect(sameValues(shown, { n: '8', t: 'a' }, { n: 7, t: 'a' })).toBe(false);
  });

  it('names what blocks saving, by field', () => {
    const shown = [
      field('name', 'text', { isRequired: true }),
      field('agree', 'boolean', { isRequired: true }),
      field('mail', 'email'),
      field('site', 'url'),
      field('age', 'number'),
      field('note', 'text'),
      field('tel', 'phone'),
    ];

    expect(
      customProblems(shown, {
        name: ' ',
        agree: false,
        mail: 'ann',
        site: 'example.com',
        age: 'x',
        tel: '12-34',
      }),
    ).toEqual({
      name: 'Fill this in.',
      agree: 'Fill this in.',
      mail: 'Enter an email address.',
      site: 'Enter a full address, like https://example.com',
      age: 'Enter a number.',
      tel: 'Enter a phone number.',
    });
    expect(
      customProblems(shown, {
        name: 'Ann',
        agree: true,
        mail: 'ann@example.com',
        site: 'https://example.com',
        tel: '+976 9911 2233',
      }),
    ).toEqual({});
    // The phone picker leaves a lone + in a field clicked into or emptied: that is no number.
    expect(customProblems(shown, { name: 'Ann', agree: true, tel: '+' })).toEqual({});
    expect(customFieldsDataOf([], shown, { name: 'Ann', agree: true, tel: '+' })).toEqual([
      { field: 'name', value: 'Ann' },
      { field: 'agree', value: true },
    ]);
    expect(customProblems([field('tel', 'phone', { isRequired: true })], { tel: '+' })).toEqual({
      tel: 'Fill this in.',
    });
    expect(groupFields([group('g', {})]).map((each) => each.id)).toEqual(['g-f']);
  });
});

describe('a repeater', () => {
  const people = field('people', 'repeater', {
    fields: [
      { ...field('name', 'text'), type: 'text', isRequired: true },
      { ...field('age', 'number'), type: 'number' },
    ],
  });

  it('keeps its rows in order, each with its fields, without the empty ones', () => {
    const values = customFieldsDataOf([], [people], {
      people: [{ name: 'Bat', age: '41' }, { name: ' ' }, {}, { name: 'Saraa' }],
    });

    expect(values).toEqual([
      { field: 'people', value: [{ name: 'Bat', age: 41 }, { name: 'Saraa' }] },
    ]);
  });

  it('is refused while a row misses a required field', () => {
    expect(customProblems([people], { people: [{ name: 'Bat' }] })).toEqual({});
    expect(Object.keys(customProblems([people], { people: [{ age: '41' }] }))).toEqual(['people']);
  });
});
