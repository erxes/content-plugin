import { describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS } from '#/core.ts';
import { clientAs, newOrg } from '#/test/clients.ts';

const P = PERMISSIONS;

const setup = async () => {
  const orgId = newOrg();

  const site = await clientAs(orgId, { userId: 'admin' }).websites.create({
    name: 'News',
    languages: ['en'],
  });

  return { orgId, site };
};

describe('publish dates', () => {
  it('dates a published post back, never ahead, and only an editor redates a live one', async () => {
    const { orgId, site } = await setup();
    const owner = clientAs(orgId, { userId: 'owner', role: 'owner' });

    const writer = clientAs(orgId, {
      userId: 'writer',
      permissions: [P.view, P.publish, P.edit, P.allLanguages],
    });

    const earlier = new Date('2026-01-02T03:04:00.000Z');
    const later = new Date(Date.now() + 86_400_000);

    const draft = await writer.posts.create({ websiteId: site.id, title: 'Back', status: 'draft' });

    await expect(
      writer.posts.update({ id: draft.id, status: 'published', publishedAt: later }),
    ).rejects.toMatchObject({ status: 400, message: 'To publish later, schedule the post' });
    await expect(
      writer.posts.update({ id: draft.id, status: 'published', publishedAt: earlier }),
    ).resolves.toMatchObject({ status: 'published', publishedAt: earlier });
    await expect(
      writer.posts.update({ id: draft.id, publishedAt: new Date('2025-05-05T05:05:00.000Z') }),
    ).rejects.toMatchObject({ status: 403 });

    const moved = new Date('2025-05-05T05:05:00.000Z');

    await expect(owner.posts.update({ id: draft.id, publishedAt: moved })).resolves.toMatchObject({
      publishedAt: moved,
    });

    // A draft keeps no publish date, whatever is sent.
    const kept = await owner.posts.create({
      websiteId: site.id,
      title: 'Later',
      status: 'draft',
      publishedAt: earlier,
    });

    expect(kept.publishedAt).toBeNull();
  });

  it('dates a post that goes live again from a draft or a schedule at that time', async () => {
    const { orgId, site } = await setup();
    const owner = clientAs(orgId, { userId: 'owner', role: 'owner' });
    const first = new Date('2026-01-02T03:04:00.000Z');

    const post = await owner.posts.create({
      websiteId: site.id,
      title: 'Back again',
      status: 'published',
      publishedAt: first,
    });

    // Edited while live, and brought back from the archive, it keeps the day it went live.
    await expect(owner.posts.update({ id: post.id, title: 'Edited' })).resolves.toMatchObject({
      publishedAt: first,
    });
    await owner.posts.update({ id: post.id, status: 'archived' });
    await expect(owner.posts.update({ id: post.id, status: 'published' })).resolves.toMatchObject({
      publishedAt: first,
    });

    // Pulled back to a draft and published again, it is dated when it went live again.
    await owner.posts.update({ id: post.id, status: 'draft' });

    const start = Date.now();
    const again = await owner.posts.update({ id: post.id, status: 'published' });

    expect(again.publishedAt?.getTime()).toBeGreaterThanOrEqual(start);

    // The list's publish does the same: dated back first, then pulled back and published.
    await owner.posts.update({ id: post.id, publishedAt: first });
    await owner.posts.update({ id: post.id, status: 'draft' });
    await owner.posts.setStatus({ ids: [post.id], status: 'published' });

    const { post: listed } = await owner.posts.get({ id: post.id });

    expect(listed.publishedAt?.getTime()).toBeGreaterThan(first.getTime());
  });
  it('lists by publish date, drafts last and newest created first among them', async () => {
    const { orgId, site } = await setup();
    const owner = clientAs(orgId, { userId: 'owner', role: 'owner' });
    const websiteId = site.id;

    const create = async (title: string, publishedAt?: Date) =>
      owner.posts.create({
        websiteId,
        title,
        ...(publishedAt
          ? { status: 'published' as const, publishedAt }
          : { status: 'draft' as const }),
      });

    // Written first, published last: the website and the default order put it first.
    const early = await create('Written early');

    await create('Old news', new Date('2026-01-01T00:00:00.000Z'));
    await create('First draft');
    await create('Second draft');
    await create('Newer news', new Date('2026-02-01T00:00:00.000Z'));
    await owner.posts.update({
      id: early.id,
      status: 'published',
      publishedAt: new Date('2026-03-01T00:00:00.000Z'),
    });

    const titles = async (sortDirection: 'asc' | 'desc') =>
      (await owner.posts.list({ websiteId, sortField: 'publishedAt', sortDirection })).posts.map(
        (post) => post.title,
      );

    expect(await titles('desc')).toEqual([
      'Written early',
      'Newer news',
      'Old news',
      'Second draft',
      'First draft',
    ]);
    expect(await titles('asc')).toEqual([
      'Old news',
      'Newer news',
      'Written early',
      'First draft',
      'Second draft',
    ]);
  });
});
