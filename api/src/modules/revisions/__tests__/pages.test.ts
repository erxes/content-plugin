import { describe, expect, it } from 'vite-plus/test';
import { websiteWithEvents } from '#/test/clients.ts';

describe("a page's versions", () => {
  it('keeps its text and blocks at every save that changes them', async () => {
    const { admin, site } = await websiteWithEvents();
    const block = { id: 'b1', type: 'text', order: 0, content: 'Hello' };

    const page = await admin.pages.create({ websiteId: site.id, name: 'About', content: 'One' });

    await admin.pages.update({ id: page.id, content: 'Two', pageItems: [block] });
    // Neither its text nor its blocks.
    await admin.pages.update({ id: page.id, status: 'published' });

    const versions = await admin.revisions.list({ pageId: page.id });

    expect(versions.map((version) => version.changed)).toEqual([['content', 'pageItems'], []]);

    const [latest] = versions;

    if (!latest) throw new Error('no version kept');

    await expect(admin.revisions.get({ id: latest.id })).resolves.toMatchObject({
      revision: { title: 'About', content: 'Two', pageItems: [block] },
      previous: { content: 'One', pageItems: [] },
    });
  });
});
