import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import type * as CoreModule from '#/core.ts';
import { PERMISSIONS } from '#/core.ts';
import { clientAs, eventsOf, newOrg } from '#/test/clients.ts';

const sent = vi.hoisted(() => ({
  calls: [] as { orgId: string; input: Record<string, unknown> }[],
  result: { created: 3, skipped: 0 },
}));

// Core's customer inbox, as the plugin calls it: each call is kept, and answers `result`.
vi.mock('#/core.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof CoreModule>()),
  core: {
    forOrg: (orgId: string) => ({
      customerNotifications: {
        create: async (input: Record<string, unknown>) => {
          sent.calls.push({ orgId, input });

          return sent.result;
        },
      },
    }),
  },
}));

beforeEach(() => {
  sent.calls = [];
  sent.result = { created: 3, skipped: 0 };
});

const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId, { userId: 'admin' });
  const website = await admin.websites.create({ name: 'News' });

  return { orgId, admin, website };
};

describe('sending a post to customers', () => {
  it("sends a published post to every customer's inbox once, on the post's timeline", async () => {
    const { orgId, admin, website } = await setup();

    const post = await admin.posts.create({
      websiteId: website.id,
      title: 'Opening hours',
      excerpt: 'We open at 9 from Monday.',
      status: 'published',
    });

    await expect(admin.posts.notify({ id: post.id })).resolves.toEqual({ created: 3, skipped: 0 });

    expect(sent.calls).toHaveLength(1);
    expect(sent.calls[0]).toMatchObject({
      orgId,
      input: {
        everyone: true,
        kind: 'content.post.published',
        title: 'Opening hours',
        body: 'We open at 9 from Monday.',
        dedupeKey: `post:${post.id}`,
        entityType: 'content.post',
        entityId: post.id,
      },
    });

    const events = await eventsOf(orgId);

    expect(events.at(-1)).toMatchObject({
      type: 'content.post.notified',
      entityId: post.id,
      actorUserId: 'admin',
      payload: { created: 3 },
    });

    // Sent again, core finds every customer has it: nothing new goes on the timeline.
    sent.result = { created: 0, skipped: 3 };

    await expect(admin.posts.notify({ id: post.id })).resolves.toEqual({ created: 0, skipped: 3 });
    expect(await eventsOf(orgId)).toHaveLength(events.length);
  });

  it('refuses a draft, and a member who cannot approve posts', async () => {
    const { orgId, admin, website } = await setup();
    const draft = await admin.posts.create({ websiteId: website.id, title: 'Soon' });

    await expect(admin.posts.notify({ id: draft.id })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });

    const writer = clientAs(orgId, {
      userId: 'writer',
      permissions: [PERMISSIONS.view, PERMISSIONS.publish, PERMISSIONS.allLanguages],
    });

    const post = await writer.posts.create({
      websiteId: website.id,
      title: 'Live',
      status: 'published',
    });

    await expect(writer.posts.notify({ id: post.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(sent.calls).toEqual([]);
  });
});
