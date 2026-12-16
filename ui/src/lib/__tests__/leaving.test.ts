import { describe, expect, it } from 'vite-plus/test';
import { linkLeaves } from '~/lib/leaving.ts';

const here = 'http://localhost:3500/content/w1/posts/detail/p1?tab=seo';

const link = (href: string, more: Partial<Parameters<typeof linkLeaves>[0]> = {}) => ({
  href,
  target: '',
  download: false,
  elsewhere: false,
  ...more,
});

describe('linkLeaves', () => {
  it('leaves for another page of the app or another site', () => {
    expect(linkLeaves(link('/content/w1/posts'), here)).toBe(true);
    expect(linkLeaves(link('/content/w1/posts/detail/p1'), here)).toBe(true);
    expect(linkLeaves(link('https://montsame.mn/'), here)).toBe(true);
    expect(linkLeaves(link('/settings', { target: '_self' }), here)).toBe(true);
  });

  it('stays for a jump within the page, a new tab or a download', () => {
    expect(linkLeaves(link('#comments'), here)).toBe(false);
    expect(linkLeaves(link('?tab=seo#top'), here)).toBe(false);
    expect(linkLeaves(link('/content/w1/posts', { target: '_blank' }), here)).toBe(false);
    expect(linkLeaves(link('/content/w1/posts', { elsewhere: true }), here)).toBe(false);
    expect(linkLeaves(link('/files/a.pdf', { download: true }), here)).toBe(false);
  });
});
