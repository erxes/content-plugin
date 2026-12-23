import { describe, expect, it } from 'vite-plus/test';
import { fromLocalInput, toLocalInput } from '~/lib/localTime.ts';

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
});
