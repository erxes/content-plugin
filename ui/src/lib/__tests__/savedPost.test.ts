import { describe, expect, it } from 'vite-plus/test';
import { pagesWithSaved, pageWithSaved } from '~/lib/savedPost.ts';

const row = (id: string, title: string) => ({ id, title, status: 'published', editingBy: null });

const page = (language: string, ...posts: ReturnType<typeof row>[]) => ({
  language,
  totalCount: posts.length,
  posts,
});

describe('a saved post in the lists already loaded', () => {
  it('takes its row’s place, keeping what only the list has', () => {
    const before = page('mn', row('a', 'Old'), row('b', 'Other'));
    const after = pageWithSaved(before, { id: 'a', title: 'New', status: 'draft' }, 'mn');

    expect(after.posts).toEqual([
      { id: 'a', title: 'New', status: 'draft', editingBy: null },
      row('b', 'Other'),
    ]);
    expect(after.totalCount).toBe(2);
  });

  it('leaves a page that lacks it, or that is read in another language, as it was', () => {
    const elsewhere = page('mn', row('b', 'Other'));
    const translated = page('en', row('a', 'In English'));

    expect(pageWithSaved(elsewhere, { id: 'a', title: 'New' }, 'mn')).toBe(elsewhere);
    expect(pageWithSaved(translated, { id: 'a', title: 'New' }, 'mn')).toBe(translated);
  });

  it('reaches every page a scrolled list loaded', () => {
    const data = {
      pages: [page('mn', row('a', 'First')), page('mn', row('b', 'Old'))],
      pageParams: [1, 2],
    };

    const after = pagesWithSaved(data, { id: 'b', title: 'New' }, 'mn');

    expect(after.pages.map((loaded) => loaded.posts[0]?.title)).toEqual(['First', 'New']);
    expect(after.pages[0]).toBe(data.pages[0]);
    expect(after.pageParams).toEqual([1, 2]);
  });
});
