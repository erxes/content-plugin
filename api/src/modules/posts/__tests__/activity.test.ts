import { call } from '@orpc/server';
import { describe, expect, it } from 'vite-plus/test';
import { settleSchedule } from '#/modules/posts/schedule.ts';
import { publicPosts } from '#/modules/public/posts.ts';
import { websiteWithEvents as setup } from '#/test/clients.ts';

describe("a post's timeline", () => {
  it('publishes what happens to a post, on the post, by the member', async () => {
    const { admin, site, since } = await setup();
    const post = await admin.posts.create({ websiteId: site.id, title: 'Hello', status: 'draft' });

    await admin.posts.update({ id: post.id, title: 'Hello world', seoTitle: 'Hi' });
    // The same text again changes nothing.
    await admin.posts.update({ id: post.id, title: 'Hello world' });
    await admin.posts.update({ id: post.id, status: 'published' });
    await admin.posts.update({ id: post.id, language: 'mn', title: 'Сайн уу' });
    await admin.posts.update({ id: post.id, language: 'mn', title: 'Сайн уу' });
    await admin.posts.toggleFeatured({ id: post.id });
    await admin.posts.setStatus({ ids: [post.id], status: 'archived' });
    await admin.posts.setStatus({ ids: [post.id], status: 'draft' });

    const copy = await admin.posts.duplicate({ id: post.id });

    // The Trash keeps the post; deleting it forever is its deletion.
    await admin.posts.remove({ id: post.id });
    await admin.posts.restore({ ids: [post.id] });
    await admin.posts.remove({ id: post.id });
    await admin.posts.purge({ ids: [post.id] });

    const events = await since();

    expect(events.map((event) => [event.type, event.summary])).toEqual([
      ['content.post.created', 'Created post "Hello"'],
      ['content.post.changed', 'Renamed "Hello" to "Hello world"'],
      ['content.post.changed', 'Changed the SEO title of "Hello world"'],
      ['content.post.published', 'Published "Hello world"'],
      ['content.post.translated', 'Translated "Hello world" into mn'],
      ['content.post.changed', 'Featured "Hello world"'],
      ['content.post.archived', 'Archived "Hello world"'],
      ['content.post.unpublished', 'Moved "Hello world" back to draft'],
      ['content.post.copied', 'Copied from "Hello world"'],
      ['content.post.trashed', 'Moved "Hello world" to the Trash'],
      ['content.post.restored', 'Restored "Hello world" from the Trash'],
      ['content.post.trashed', 'Moved "Hello world" to the Trash'],
      ['content.post.deleted', 'Deleted post "Hello world"'],
    ]);
    expect(
      events.every(
        (event) =>
          event.entityType === 'content.post' &&
          event.entityId === (event.type === 'content.post.copied' ? copy.id : post.id) &&
          event.actorUserId === 'ann' &&
          event.subjectId === null,
      ),
    ).toBe(true);
    expect(events[1]).toMatchObject({
      link: `/content/post/${post.id}`,
      payload: {
        postId: post.id,
        websiteId: site.id,
        title: 'Hello world',
        field: 'title',
        before: 'Hello',
        after: 'Hello world',
      },
    });
    expect(events.every((event) => typeof event.payload.slug === 'string')).toBe(true);
    expect(events[3]?.payload).toMatchObject({ status: 'published', before: 'draft' });
    // Each event names the post's status then, so a website refreshes only for a live post.
    expect(events.map((event) => event.payload.status)).toEqual([
      'draft',
      'draft',
      'draft',
      'published',
      'published',
      'published',
      'archived',
      'draft',
      'draft',
      'draft',
      'draft',
      'draft',
      'draft',
    ]);
  });

  it("publishes a change of a post's author", async () => {
    const { admin, site, since } = await setup();
    const post = await admin.posts.create({ websiteId: site.id, title: 'Byline' });

    await admin.posts.update({ id: post.id, authorId: 'bat' });

    expect((await since()).at(-1)).toMatchObject({
      type: 'content.post.changed',
      summary: 'Changed the author of "Byline"',
      payload: { field: 'authorId', before: 'ann', after: 'bat', websiteId: site.id },
    });
  });

  it("puts a customer's post on the customer's timeline too", async () => {
    const { orgId, admin, site, since } = await setup();

    const post = await call(
      publicPosts.create,
      { title: 'My story' },
      {
        context: {
          site: {
            orgId,
            websiteId: site.id,
            access: 'write',
            keyKind: 'publishable',
            customer: { orgId, customerId: 'cus-1', portalId: 'portal-1', agentId: null },
          },
        },
      },
    );

    await admin.posts.setStatus({ ids: [post.id], status: 'published' });
    await admin.posts.update({ id: post.id, seoTitle: 'Story' });
    await admin.posts.remove({ id: post.id });
    await admin.posts.purge({ ids: [post.id] });

    const events = await since();

    expect(events.map((event) => [event.type, event.actorUserId, event.subjectId])).toEqual([
      ['content.post.created', null, 'cus-1'],
      ['content.post.published', 'ann', 'cus-1'],
      // An edit stays on the post.
      ['content.post.changed', 'ann', null],
      ['content.post.trashed', 'ann', 'cus-1'],
      ['content.post.deleted', 'ann', 'cus-1'],
    ]);
    expect(events.every((event) => event.entityId === post.id)).toBe(true);
    expect(events[0]).toMatchObject({
      subjectType: 'customer',
      payload: { authorKind: 'customer' },
    });
  });

  it('publishes a scheduled post going live once, by nobody', async () => {
    const { orgId, admin, site, since } = await setup();

    await admin.posts.create({
      websiteId: site.id,
      title: 'Later',
      status: 'scheduled',
      scheduledAt: new Date(Date.now() - 60_000),
    });
    await settleSchedule(orgId);
    await settleSchedule(orgId);

    expect((await since()).map((event) => [event.type, event.actorUserId])).toEqual([
      ['content.post.created', 'ann'],
      ['content.post.published', null],
    ]);
  });

  it("keeps one organisation's post events from another", async () => {
    const { admin, site, since } = await setup();
    const other = await setup();

    await admin.posts.create({ websiteId: site.id, title: 'Private' });

    expect(await since()).toHaveLength(1);
    expect(await other.since()).toEqual([]);
  });
});

describe('the Trash', () => {
  it("tells a website's server a live post left its pages, and came back", async () => {
    const { admin, site, since } = await setup();

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Live',
      status: 'published',
    });

    const { length: published } = await since();

    await admin.posts.remove({ id: post.id });
    await admin.posts.restore({ ids: [post.id] });

    const events = (await since()).slice(published);
    expect(events.map((event) => event.type)).toEqual([
      'content.post.trashed',
      'content.post.restored',
    ]);

    // Its status is unchanged: still published, so the website refreshes its pages.
    for (const event of events) {
      expect(event.payload).toMatchObject({
        postId: post.id,
        websiteId: site.id,
        status: 'published',
      });
    }
  });
});
