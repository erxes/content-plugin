import { formatter } from 'erxes-ui';
import { describe, expect, it, vi } from 'vite-plus/test';
import { fromLocalInput, offsetAt, toLocalInput } from '~/lib/localTime.ts';

describe('local date and time', () => {
  it('round-trips local dates', () => {
    expect(toLocalInput(new Date('2030-01-02T03:04'))).toBe('2030-01-02T03:04');
    expect(fromLocalInput('2030-01-02T03:04')).toEqual(new Date('2030-01-02T03:04'));
  });

  it('reads nothing, or what is not a date, as empty', () => {
    expect(toLocalInput(null)).toBe('');
    expect(toLocalInput('soon')).toBe('');
    expect(fromLocalInput('')).toBeNull();
  });

  it('gives the offset on the chosen day, not today', () => {
    const { date } = formatter('en');

    // The browser's zone; summer and winter in New York, whatever the day the test runs.
    vi.stubEnv('TZ', 'America/New_York');

    try {
      expect(offsetAt(date, new Date('2027-07-01T13:00:00Z'))).toBe('UTC-4');
      expect(offsetAt(date, new Date('2027-12-01T14:00:00Z'))).toBe('UTC-5');
      vi.stubEnv('TZ', 'Asia/Ulaanbaatar');
      expect(offsetAt(date, new Date('2027-07-01T00:00:00Z'))).toBe('UTC+8');
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
