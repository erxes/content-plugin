import { ORPCError } from '@orpc/server';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import type * as CoreModule from '#/core.ts';
import { PERMISSIONS } from '#/core.ts';
import { saveInCore } from '#/modules/websites/sign-in.ts';
import { clientAs, jobsOf, newOrg } from '#/test/clients.ts';

const core = vi.hoisted(() => ({
  saved: new Map<string, { name: string; origins: string[] }>(),
  shared: new Map<string, { name: string; origins: string[]; plugins: Map<string, string> }>(),
  made: 0,
}));

// Core's portals, by record id; a website's portal is `portal-<record id>`. Like core, a save
// looks for the record's portal, then makes one when there is none. A member-made portal lives
// in `core.shared` until a plugin's record attaches to it.
vi.mock('#/core.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof CoreModule>()),
  core: {
    forOrg: () => ({
      portals: {
        save: async (input: { recordId: string; name: string; origins: string[] }) => {
          const known = core.saved.has(input.recordId);

          await new Promise((resolve) => setTimeout(resolve, 10));

          if (!known) core.made += 1;

          core.saved.set(input.recordId, { name: input.name, origins: input.origins });

          return { id: `portal-${input.recordId}` };
        },
        list: async () => ({
          data: [...core.shared].map(([id, portal]) => ({
            id,
            name: portal.name,
            plugins: [...portal.plugins.keys()],
          })),
        }),
        get: async ({ id }: { id: string }) => {
          const portal = core.shared.get(id);

          if (!portal) throw new ORPCError('NOT_FOUND', { status: 404 });

          return {
            id,
            name: portal.name,
            origins: portal.origins,
            plugins: [...portal.plugins.keys()],
          };
        },
        attach: async ({ id, recordId }: { id: string; recordId: string }) => {
          const portal = core.shared.get(id);

          if (!portal) throw new ORPCError('UNKNOWN_PORTAL', { status: 400 });

          portal.plugins.set('content', recordId);

          return { portalId: id, plugin: 'content', recordId };
        },
        detach: async ({ recordId }: { recordId: string }) => {
          if (core.saved.delete(recordId)) return { ok: true };

          const entry = [...core.shared.values()].find((portal) =>
            [...portal.plugins.values()].includes(recordId),
          );

          if (!entry) throw new ORPCError('UNKNOWN_PORTAL', { status: 400 });

          for (const [plugin, record] of entry.plugins) {
            if (record === recordId) entry.plugins.delete(plugin);
          }

          return { ok: true };
        },
      },
    }),
  },
}));

beforeEach(() => {
  core.saved = new Map();
  core.shared = new Map();
  core.made = 0;
});

const saves = async (orgId: string) =>
  (await jobsOf(orgId)).filter((job) => job.name === 'websites.save-in-core').length;

describe("a website's portal in core", () => {
  it('follows the website: added, renamed, given web addresses and deleted', async () => {
    const orgId = newOrg();
    const admin = clientAs(orgId);
    const site = await admin.websites.create({ name: 'Shop' });

    expect(await saves(orgId)).toBe(1);
    await expect(saveInCore(orgId, site.id)).resolves.toBe(`portal-${site.id}`);
    expect(core.saved.get(site.id)).toEqual({ name: 'Shop', origins: [] });
    await expect(admin.websites.get({ id: site.id })).resolves.toMatchObject({
      portalId: `portal-${site.id}`,
    });

    // Only the name and web addresses are core's.
    await admin.websites.update({ id: site.id, publicUrl: 'https://shop.example.com' });
    expect(await saves(orgId)).toBe(1);

    await expect(
      admin.websites.update({
        id: site.id,
        name: 'Store',
        origins: ['HTTPS://Shop.Example.com', 'http://localhost:3000'],
      }),
    ).resolves.toMatchObject({ origins: ['https://shop.example.com', 'http://localhost:3000'] });
    expect(await saves(orgId)).toBe(2);
    await saveInCore(orgId, site.id);
    expect(core.saved.get(site.id)).toEqual({
      name: 'Store',
      origins: ['https://shop.example.com', 'http://localhost:3000'],
    });

    await admin.websites.remove({ id: site.id });
    expect(await saves(orgId)).toBe(3);
    await expect(saveInCore(orgId, site.id)).resolves.toBeNull();
    expect(core.saved.has(site.id)).toBe(false);
    // Core runs a job again after a lost answer.
    await expect(saveInCore(orgId, site.id)).resolves.toBeNull();
  });

  it('makes one portal when the job and a member save the website at once', async () => {
    const orgId = newOrg();
    const admin = clientAs(orgId);
    const site = await admin.websites.create({ name: 'Shop' });

    await expect(
      Promise.all([saveInCore(orgId, site.id), admin.websites.signIn({ id: site.id })]),
    ).resolves.toEqual([`portal-${site.id}`, { portalId: `portal-${site.id}` }]);
    expect(core.made).toBe(1);
  });

  it('takes web addresses as core does', async () => {
    const admin = clientAs(newOrg());
    const site = await admin.websites.create({ name: 'Shop' });

    for (const origins of [
      ['https://shop.example.com/store'],
      ['http://shop.example.com'],
      ['https://shop.example.com', 'https://shop.example.com'],
    ]) {
      await expect(admin.websites.update({ id: site.id, origins })).rejects.toMatchObject({
        status: 400,
      });
    }
  });

  it('gives a website made before sign-in its portal id the first time a member asks', async () => {
    const orgId = newOrg();
    const admin = clientAs(orgId, { userId: 'ann' });

    const site = await admin.websites.create({
      name: 'Blog',
      accessPolicy: 'assigned',
      memberIds: ['ann'],
    });

    await expect(admin.websites.signIn({ id: site.id })).resolves.toEqual({
      portalId: `portal-${site.id}`,
    });
    expect(core.saved.get(site.id)).toEqual({ name: 'Blog', origins: [] });

    await expect(
      clientAs(orgId, { userId: 'outsider' }).websites.signIn({ id: site.id }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      clientAs(orgId, { permissions: [PERMISSIONS.publish] }).websites.signIn({ id: site.id }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(clientAs(newOrg()).websites.signIn({ id: site.id })).rejects.toMatchObject({
      status: 404,
    });
  });

  it('lets a website share a portal made in Settings › Portals, and leave it again', async () => {
    const orgId = newOrg();
    const admin = clientAs(orgId);
    const site = await admin.websites.create({ name: 'Journal' });
    const sharedId = 'portal-shared-1';

    core.shared.set(sharedId, {
      name: 'Temptation',
      origins: ['https://www.example.mn'],
      plugins: new Map(),
    });

    await expect(admin.websites.attach({ id: site.id, portalId: sharedId })).resolves.toEqual({
      portalId: sharedId,
      portalShared: true,
    });
    expect(core.shared.get(sharedId)?.plugins.get('content')).toBe(site.id);
    await expect(admin.websites.get({ id: site.id })).resolves.toMatchObject({
      portalId: sharedId,
      portalShared: true,
      origins: ['https://www.example.mn'],
    });

    // Its web addresses are the portal's now: changing them on the website is refused,
    // and renaming the website leaves the shared portal's name alone.
    await expect(
      admin.websites.update({ id: site.id, origins: ['https://elsewhere.example.mn'] }),
    ).rejects.toMatchObject({ status: 400 });
    await admin.websites.update({ id: site.id, name: 'Journal Two' });
    await saveInCore(orgId, site.id);
    expect(core.shared.get(sharedId)?.name).toBe('Temptation');

    // A portal takes one website: another is refused, and so is a portal that is not there.
    const second = await admin.websites.create({ name: 'Docs' });

    await expect(
      admin.websites.attach({ id: second.id, portalId: sharedId }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(
      admin.websites.attach({ id: second.id, portalId: 'no-such-portal' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    // Off it again: the website gets a portal of its own; the shared one stays the organisation's.
    await expect(admin.websites.detach({ id: site.id })).resolves.toEqual({
      portalId: `portal-${site.id}`,
      portalShared: false,
    });
    expect(core.shared.get(sharedId)?.plugins.size).toBe(0);
    expect(core.saved.get(site.id)?.origins).toEqual(['https://www.example.mn']);
    await expect(admin.websites.detach({ id: site.id })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    await expect(
      clientAs(orgId, { permissions: [PERMISSIONS.publish] }).websites.portals({ id: site.id }),
    ).rejects.toMatchObject({ status: 403 });
  });
});
