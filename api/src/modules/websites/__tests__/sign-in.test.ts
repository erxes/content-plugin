import { ORPCError } from '@orpc/server';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { config } from '#/config.ts';
import type * as CoreModule from '#/core.ts';
import { PERMISSIONS } from '#/core.ts';
import { clientAs, newOrg } from '#/test/clients.ts';

interface Portal {
  name: string;
  origins: string[];
  /** Plugin → its record on the portal. */
  plugins: Map<string, string>;
}

const core = vi.hoisted(() => ({
  portals: new Map<string, Portal>(),
  /** Every portal call the plugin made, by name. */
  calls: [] as string[],
  /** Core refuses every call, as when it can't be reached. */
  down: false,
}));

const recordOn = (portal: Portal) => portal.plugins.get('content');

/** The portal a record is on, as core keeps one portal per record of a plugin. */
const portalOf = (recordId: string) =>
  [...core.portals].find(([, portal]) => recordOn(portal) === recordId);

const called = (name: string) => {
  core.calls.push(name);

  if (core.down) throw new ORPCError('SERVICE_UNAVAILABLE', { status: 503 });
};

// Core's portals, by id. Like core, a save renames the record's portal, or makes a new one with
// the record on it when it is on none; attach moves the record; detach takes it off its portal.
vi.mock('#/core.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof CoreModule>()),
  core: {
    forOrg: () => ({
      portals: {
        list: async () => {
          called('list');

          return {
            data: [...core.portals].map(([id, portal]) => ({
              id,
              name: portal.name,
              plugins: [...portal.plugins.keys()],
            })),
          };
        },
        get: async ({ id }: { id: string }) => {
          called('get');

          const portal = core.portals.get(id);

          if (!portal) throw new ORPCError('NOT_FOUND', { status: 404 });

          return {
            id,
            name: portal.name,
            origins: portal.origins,
            plugins: [...portal.plugins.keys()],
          };
        },
        save: async (input: { recordId: string; name: string; origins: string[] }) => {
          called('save');

          const [id = `portal-${core.portals.size + 1}`] = portalOf(input.recordId) ?? [];

          core.portals.set(id, {
            name: input.name,
            origins: input.origins,
            plugins: new Map([['content', input.recordId]]),
          });

          return { id };
        },
        attach: async ({ id, recordId }: { id: string; recordId: string }) => {
          called('attach');

          const portal = core.portals.get(id);

          if (!portal) throw new ORPCError('UNKNOWN_PORTAL', { status: 400 });

          portalOf(recordId)?.[1].plugins.delete('content');
          portal.plugins.set('content', recordId);

          return { portalId: id, plugin: 'content', recordId };
        },
        detach: async ({ recordId }: { recordId: string }) => {
          called('detach');

          const found = portalOf(recordId);

          if (!found) throw new ORPCError('UNKNOWN_PORTAL', { status: 400 });

          found[1].plugins.delete('content');

          return { ok: true };
        },
      },
    }),
  },
}));

beforeEach(() => {
  core.portals = new Map();
  core.calls = [];
  core.down = false;
});

/** A portal made in Settings › Portals, with no website on it. */
const memberMade = (id: string, name: string) => {
  core.portals.set(id, { name, origins: ['https://www.example.mn'], plugins: new Map() });

  return id;
};

const NEW_PORTAL = {
  kind: 'new' as const,
  name: 'Shop',
  origins: ['https://shop.example.com'],
};

describe("a website's portal in core", () => {
  it('is a new portal when the member asks for one, named and addressed as they typed', async () => {
    const admin = clientAs(newOrg());
    const site = await admin.websites.create({ name: 'Shop', portal: NEW_PORTAL });

    expect(site.portalId).toBe('portal-1');
    expect(core.portals.get('portal-1')).toEqual({
      name: 'Shop',
      origins: ['https://shop.example.com'],
      plugins: new Map([['content', site.id]]),
    });
    await expect(admin.websites.signIn({ id: site.id })).resolves.toEqual({
      portalId: 'portal-1',
      address: `${config.publicUrl}/portal/v1`,
    });
  });

  it('is a portal made in Settings › Portals, unless a website is on it already', async () => {
    const admin = clientAs(newOrg());
    const shared = memberMade('portal-shared', 'Temptation');

    const site = await admin.websites.create({
      name: 'Journal',
      portal: { kind: 'existing', portalId: shared },
    });

    expect(site.portalId).toBe(shared);
    expect(core.portals.get(shared)?.plugins.get('content')).toBe(site.id);

    // A portal takes one website, and a portal core doesn't have is refused: no website is made.
    await expect(
      admin.websites.create({ name: 'Docs', portal: { kind: 'existing', portalId: shared } }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(
      admin.websites.create({ name: 'Docs', portal: { kind: 'existing', portalId: 'gone' } }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'No such portal' });
    expect((await admin.websites.list()).map((website) => website.name)).toEqual(['Journal']);
  });

  it('is none until a member picks one: nothing is made in core', async () => {
    const admin = clientAs(newOrg());
    const site = await admin.websites.create({ name: 'Blog' });

    expect(site.portalId).toBeNull();
    expect(core.calls).toEqual([]);
    await expect(admin.websites.signIn({ id: site.id })).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: 'This website has no portal yet',
    });

    // The create dialog lists the organisation's portals with no website named.
    memberMade('portal-shared', 'Temptation');
    await expect(admin.websites.portals()).resolves.toEqual([
      { id: 'portal-shared', name: 'Temptation', plugins: [] },
    ]);
  });

  it('leaves the website made, without a portal, when core fails to make one', async () => {
    const admin = clientAs(newOrg());

    core.down = true;

    const site = await admin.websites.create({ name: 'Shop', portal: NEW_PORTAL });

    expect(site.portalId).toBeNull();
    await expect(admin.websites.get({ id: site.id })).resolves.toMatchObject({ portalId: null });
  });

  it("is never renamed or re-addressed by the website: those are core's", async () => {
    const admin = clientAs(newOrg());
    const site = await admin.websites.create({ name: 'Shop', portal: NEW_PORTAL });

    core.calls = [];
    await admin.websites.update({ id: site.id, name: 'Store', publicUrl: 'https://store.mn' });
    expect(core.calls).toEqual([]);
    expect(core.portals.get('portal-1')?.name).toBe('Shop');
  });

  it('moves to a portal made in Settings › Portals, or to a new one', async () => {
    const orgId = newOrg();
    const admin = clientAs(orgId);
    const site = await admin.websites.create({ name: 'Shop', portal: NEW_PORTAL });
    const shared = memberMade('portal-shared', 'Temptation');

    await expect(
      admin.websites.setPortal({ id: site.id, portal: { kind: 'existing', portalId: shared } }),
    ).resolves.toEqual({ portalId: shared });
    expect(core.portals.get(shared)?.plugins.get('content')).toBe(site.id);
    expect(core.portals.get('portal-1')?.plugins.size).toBe(0);

    // Its own portal again: it leaves the shared one first, so that one keeps its name.
    await expect(
      admin.websites.setPortal({
        id: site.id,
        portal: { kind: 'new', name: 'Shop again', origins: [] },
      }),
    ).resolves.toEqual({ portalId: 'portal-3' });
    expect(core.portals.get(shared)).toMatchObject({ name: 'Temptation', plugins: new Map() });
    expect(core.portals.get('portal-3')?.name).toBe('Shop again');
    await expect(admin.websites.get({ id: site.id })).resolves.toMatchObject({
      portalId: 'portal-3',
    });

    // Another website can't take a portal this one is on.
    const other = await admin.websites.create({ name: 'Docs' });

    await expect(
      admin.websites.setPortal({
        id: other.id,
        portal: { kind: 'existing', portalId: 'portal-3' },
      }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });

    const choice = { kind: 'existing', portalId: shared } as const;

    await expect(
      clientAs(orgId, { permissions: [PERMISSIONS.publish] }).websites.setPortal({
        id: site.id,
        portal: choice,
      }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      clientAs(newOrg()).websites.setPortal({ id: site.id, portal: choice }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      clientAs(orgId, { permissions: [PERMISSIONS.publish] }).websites.portals(),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('comes off its portal when the website is deleted; the portal stays', async () => {
    const admin = clientAs(newOrg());
    const site = await admin.websites.create({ name: 'Shop', portal: NEW_PORTAL });

    await admin.websites.remove({ id: site.id });
    expect(core.portals.get('portal-1')?.plugins.size).toBe(0);

    // A website with no portal leaves core alone.
    const blog = await admin.websites.create({ name: 'Blog' });

    core.calls = [];
    await admin.websites.remove({ id: blog.id });
    expect(core.calls).toEqual([]);
  });
});
