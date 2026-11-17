import { describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS } from '#/core.ts';
import { clientAs, newOrg } from '#/test/clients.ts';

describe('websites', () => {
  it('creates, lists, updates and deletes a website', async () => {
    const client = clientAs(newOrg());

    const site = await client.websites.create({
      name: 'News',
      languages: ['en', 'mn'],
      language: 'mn',
    });

    expect(site).toMatchObject({ name: 'News', language: 'mn', languages: ['mn', 'en'] });
    expect(site).not.toHaveProperty('orgId');

    await expect(
      client.websites.update({ id: site.id, postUrlPrefix: 'blog/', postUrlField: 'slug' }),
    ).resolves.toMatchObject({ postUrlPrefix: '/blog', postUrlField: 'slug' });
    await expect(client.websites.list()).resolves.toMatchObject({
      data: [{ id: site.id, canOpen: true }],
    });
    await expect(client.websites.remove({ id: site.id })).resolves.toEqual({ id: site.id });
    await expect(client.websites.list()).resolves.toEqual({ data: [] });
  });

  it("never shows another organisation's website", async () => {
    const site = await clientAs(newOrg()).websites.create({ name: 'Ours' });
    const other = clientAs(newOrg());

    await expect(other.websites.list()).resolves.toEqual({ data: [] });
    await expect(other.websites.get({ id: site.id })).rejects.toMatchObject({ status: 404 });
    await expect(other.websites.remove({ id: site.id })).rejects.toMatchObject({ status: 404 });
  });

  it('lets only assigned members and owners open an assigned website', async () => {
    const orgId = newOrg();
    const admin = clientAs(orgId);

    const site = await admin.websites.create({
      name: 'Private',
      accessPolicy: 'assigned',
      memberIds: ['editor'],
    });

    const outsider = clientAs(orgId, { userId: 'outsider' });

    await expect(outsider.websites.list()).resolves.toMatchObject({
      data: [{ id: site.id, canOpen: false }],
    });
    await expect(outsider.websites.get({ id: site.id })).rejects.toMatchObject({ status: 403 });
    await expect(
      clientAs(orgId, { userId: 'editor' }).websites.get({ id: site.id }),
    ).resolves.toMatchObject({ id: site.id });
    await expect(
      clientAs(orgId, {
        userId: 'boss',
        role: 'owner',
        permissions: [PERMISSIONS.view],
      }).websites.get({ id: site.id }),
    ).resolves.toMatchObject({ id: site.id });
  });

  it('needs website.manage to change websites', async () => {
    const viewer = clientAs(newOrg(), { permissions: [PERMISSIONS.view] });

    await expect(viewer.websites.create({ name: 'Nope' })).rejects.toMatchObject({ status: 403 });
  });

  it('moves the content when the default language changes', async () => {
    const client = clientAs(newOrg());

    const site = await client.websites.create({
      name: 'Bilingual',
      language: 'en',
      languages: ['mn'],
    });

    const post = await client.posts.create({
      websiteId: site.id,
      title: 'Hello',
      content: '<p>English</p>',
    });

    await client.posts.update({
      id: post.id,
      language: 'mn',
      title: 'Сайн уу',
      content: '<p>Монгол</p>',
    });
    await client.websites.update({ id: site.id, language: 'mn' });

    const inMn = await client.posts.get({ id: post.id, language: 'mn' });
    const inEn = await client.posts.get({ id: post.id, language: 'en' });

    expect(inMn.post).toMatchObject({ title: 'Сайн уу', content: '<p>Монгол</p>' });
    expect(inEn.post).toMatchObject({
      title: 'Hello',
      content: '<p>English</p>',
      translated: true,
    });
    expect(inEn.translations.map((t) => t.language)).toEqual(['en']);
  });

  it('shows a website API key once and stores only its hash', async () => {
    const client = clientAs(newOrg());
    const site = await client.websites.create({ name: 'Keyed' });

    const { key, preview } = await client.websiteKeys.replace({
      websiteId: site.id,
      access: 'write',
    });

    expect(key).toMatch(/^ck_org-[\w-]+_[0-9a-f]{64}$/u);
    await expect(client.websiteKeys.get({ websiteId: site.id })).resolves.toMatchObject({
      preview,
      access: 'write',
    });
    await expect(clientAs(newOrg()).websiteKeys.get({ websiteId: site.id })).rejects.toMatchObject({
      status: 404,
    });
  });
});
