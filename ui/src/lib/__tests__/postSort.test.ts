import { describe, expect, it } from 'vite-plus/test';
import { nextPostSort } from '@/posts/postSort.ts';

describe('post list header clicks', () => {
  it('sorts a date or views newest first, then oldest, then off', () => {
    const first = nextPostSort(
      { by: 'createdAt', direction: 'desc' },
      { by: 'publishedAt', direction: 'asc' },
    );

    expect(first).toEqual({ by: 'publishedAt', direction: 'desc' });

    const second = nextPostSort(first, null);

    expect(second).toEqual({ by: 'publishedAt', direction: 'asc' });
    expect(nextPostSort(second, { by: 'publishedAt', direction: 'desc' })).toBeNull();
    expect(nextPostSort(null, { by: 'views', direction: 'asc' })).toEqual({
      by: 'views',
      direction: 'desc',
    });
  });

  it('sorts a title A to Z first, as the table cycles', () => {
    expect(nextPostSort(null, { by: 'title', direction: 'asc' })).toEqual({
      by: 'title',
      direction: 'asc',
    });
    expect(nextPostSort({ by: 'title', direction: 'desc' }, null)).toBeNull();
  });
});
