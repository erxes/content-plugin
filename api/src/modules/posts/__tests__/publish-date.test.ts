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
});
