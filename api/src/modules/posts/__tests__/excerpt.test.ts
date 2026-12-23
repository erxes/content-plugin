import { describe, expect, it } from 'vite-plus/test';
import { clientAs, newOrg } from '#/test/clients.ts';

const setup = async () => {
  const admin = clientAs(newOrg(), { userId: 'admin' });
  const site = await admin.websites.create({ name: 'News', kind: 'news' });

  return { admin, site };
};

describe('a post excerpt taken from the content', () => {
  it('holds the text a reader sees, however deep the HTML nests', async () => {
    const { admin, site } = await setup();

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Nested',
      content: `<h2>Tender</h2><p>Bids &amp; <a href="https://x.mn">offers</a></p><img src="/a.png" alt="map"><script>track()</script><ul><li>One</li><li>Two</li></ul>`,
    });

    expect(post.excerpt).toBe('Tender Bids & offers One Two');

    const deep = await admin.posts.create({
      websiteId: site.id,
      title: 'Deep',
      content: `${'<div><span>'.repeat(50_000)}Deep text`,
    });

    expect(deep.excerpt).toBe('Deep text');

    const started = performance.now();

    const stray = await admin.posts.create({
      websiteId: site.id,
      title: 'Stray',
      content: `${'<div>'.repeat(150_000)}<details><summary>Question</summary>Answer</details>${'</b>'.repeat(150_000)}`,
    });

    expect(stray.excerpt).toBe('Question Answer');
    expect(performance.now() - started).toBeLessThan(5000);
  });
});
