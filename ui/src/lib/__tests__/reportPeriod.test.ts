import { describe, expect, it } from 'vite-plus/test';
import { periodSearch, rangeOf, searchOf } from '@/reports/period.ts';

const now = new Date(Date.UTC(2026, 10, 23, 15, 30));
const none = { from: null, to: null };
const utc = (...parts: [number, number, number, ...number[]]) => new Date(Date.UTC(...parts));

describe('report periods', () => {
  it('starts rolling periods at the start of a UTC day, today included', () => {
    expect(rangeOf('7d', none, now)).toEqual({ from: utc(2026, 10, 17) });
    expect(rangeOf('90d', none, now).from).toEqual(utc(2026, 7, 26));
  });

  it('reads this year from January, and all time with no start', () => {
    expect(rangeOf('year', none, now)).toEqual({ from: utc(2026, 0, 1) });
    expect(rangeOf('all', none, now)).toEqual({});
  });

  it('takes the picked calendar days whole, and falls back to 30 days until both are picked', () => {
    const picked = { from: new Date(2026, 9, 1, 12), to: new Date(2026, 9, 5, 9) };

    expect(rangeOf('custom', picked, now)).toEqual({
      from: utc(2026, 9, 1),
      to: utc(2026, 9, 5, 23, 59, 59, 999),
    });
    expect(rangeOf('custom', { from: picked.from, to: null }, now)).toEqual(
      rangeOf('30d', none, now),
    );
  });
});

describe('periodSearch', () => {
  it('keeps only the period, so the next report covers the same days', () => {
    expect(periodSearch('?period=custom&from=2026-10-01&to=2026-10-31&advanced=x')).toBe(
      '?period=custom&from=2026-10-01&to=2026-10-31',
    );
    expect(periodSearch('?period=7d')).toBe('?period=7d');
    expect(periodSearch('?advanced=x')).toBe('');
    expect(periodSearch('')).toBe('');
  });
});

describe('searchOf', () => {
  it("opens a report on a card's days, picked ones only for a custom range", () => {
    const picked = { from: utc(2026, 9, 1), to: utc(2026, 9, 31) };

    expect(searchOf({ period: 'custom', picked })).toBe(
      '?period=custom&from=2026-10-01&to=2026-10-31',
    );
    expect(searchOf({ period: '7d', picked })).toBe('?period=7d');
  });
});
