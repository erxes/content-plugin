import { describe, expect, it } from 'vite-plus/test';
import { rangeOf } from '@/overview/period.ts';

const now = new Date(Date.UTC(2026, 10, 23, 15, 30));
const none = { from: null, to: null };
const utc = (...parts: [number, number, number, ...number[]]) => new Date(Date.UTC(...parts));

describe('overview periods', () => {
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
