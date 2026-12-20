import { describe, expect, it } from 'vite-plus/test';
import { settleSchedule } from '#/modules/posts/schedule.ts';
import { clientAs, eventsOf, jobsOf, newOrg } from '#/test/clients.ts';

const MINUTE = 60_000;

const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId, { userId: 'admin' });
  const site = await admin.websites.create({ name: 'News' });

  return { orgId, admin, site };
};

const statusesOf = async (admin: ReturnType<typeof clientAs>, websiteId: string) =>
  Object.fromEntries(
    (await admin.posts.list({ websiteId })).posts.map((post) => [post.title, post.status]),
  );

describe('the schedule job', () => {
  it('is the only thing that publishes: reading a due post changes nothing', async () => {
    const { orgId, admin, site } = await setup();

    const due = await admin.posts.create({
      websiteId: site.id,
      title: 'Due',
      status: 'scheduled',
      scheduledAt: new Date(Date.now() - MINUTE),
    });

    const before = (await eventsOf(orgId)).length;

    await expect(statusesOf(admin, site.id)).resolves.toEqual({ Due: 'scheduled' });
    await expect(admin.posts.get({ id: due.id })).resolves.toMatchObject({
      post: { status: 'scheduled', publishedAt: null },
    });
    await expect(admin.posts.mostViewed({ websiteId: site.id })).resolves.toEqual([]);
    expect(await eventsOf(orgId)).toHaveLength(before);
  });

  it('publishes due posts at their time, archives expired ones and leaves later ones', async () => {
    const { orgId, admin, site } = await setup();
    const past = new Date(Date.now() - MINUTE);

    const due = await admin.posts.create({
      websiteId: site.id,
      title: 'Due',
      status: 'scheduled',
      scheduledAt: past,
    });

    const expired = await admin.posts.create({
      websiteId: site.id,
      title: 'Old',
      status: 'published',
      archiveAt: past,
    });

    await admin.posts.create({
      websiteId: site.id,
      title: 'Later',
      status: 'scheduled',
      scheduledAt: new Date(Date.now() + 60 * MINUTE),
    });

    const before = (await eventsOf(orgId)).length;

    await settleSchedule(orgId);

    await expect(statusesOf(admin, site.id)).resolves.toEqual({
      Due: 'published',
      Old: 'archived',
      Later: 'scheduled',
    });
    await expect(admin.posts.get({ id: due.id })).resolves.toMatchObject({
      post: { publishedAt: past },
    });
    // Nobody did it: the events name no member.
    expect((await eventsOf(orgId)).slice(before)).toEqual([
      expect.objectContaining({
        type: 'content.post.published',
        entityId: due.id,
        actorUserId: null,
      }),
      expect.objectContaining({
        type: 'content.post.archived',
        entityId: expired.id,
        actorUserId: null,
      }),
    ]);
    // Going live reaches the post's subscribers, as a member's publish does.
    expect(await jobsOf(orgId)).toContainEqual({
      name: 'posts.notify-subscribers',
      payload: { postId: due.id },
      runAt: null,
    });
  });

  it('dates a post live before and scheduled again at its new time', async () => {
    const { orgId, admin, site } = await setup();
    const past = new Date(Date.now() - MINUTE);

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Again',
      status: 'published',
      publishedAt: new Date('2026-01-02T03:04:00.000Z'),
    });

    await admin.posts.update({ id: post.id, status: 'scheduled', scheduledAt: past });
    await settleSchedule(orgId);

    await expect(admin.posts.get({ id: post.id })).resolves.toMatchObject({
      post: { status: 'published', publishedAt: past },
    });
  });

  it("is queued for each post's next change, again when the time moves", async () => {
    const { orgId, admin, site } = await setup();
    const at = new Date(Date.now() + 60 * MINUTE);
    const moved = new Date(Date.now() + 120 * MINUTE);

    const post = await admin.posts.create({
      websiteId: site.id,
      title: 'Soon',
      status: 'scheduled',
      scheduledAt: at,
    });

    await admin.posts.update({ id: post.id, scheduledAt: moved });
    await admin.posts.create({
      websiteId: site.id,
      title: 'Until Friday',
      status: 'published',
      archiveAt: at,
    });
    await admin.posts.create({ websiteId: site.id, title: 'Plain', status: 'published' });

    const settles = (await jobsOf(orgId)).filter((job) => job.name === 'posts.settle-schedule');

    expect(settles.map((job) => job.runAt)).toEqual([
      at.toISOString(),
      moved.toISOString(),
      at.toISOString(),
    ]);
  });

  it('refuses a scheduled post without a publish time', async () => {
    const { admin, site } = await setup();

    await expect(
      admin.posts.create({ websiteId: site.id, title: 'When?', status: 'scheduled' }),
    ).rejects.toMatchObject({ status: 400 });

    const draft = await admin.posts.create({ websiteId: site.id, title: 'Draft' });

    await expect(
      admin.posts.setStatus({ ids: [draft.id], status: 'scheduled' }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(statusesOf(admin, site.id)).resolves.toEqual({ Draft: 'draft' });
  });

  it('is safe to repeat and settles one organisation only', async () => {
    const mine = await setup();
    const theirs = await setup();
    const past = new Date(Date.now() - MINUTE);

    for (const { admin, site } of [mine, theirs]) {
      await admin.posts.create({
        websiteId: site.id,
        title: 'Due',
        status: 'scheduled',
        scheduledAt: past,
      });
    }

    await settleSchedule(mine.orgId);

    const events = (await eventsOf(mine.orgId)).length;

    await settleSchedule(mine.orgId);

    expect(await eventsOf(mine.orgId)).toHaveLength(events);
    await expect(statusesOf(mine.admin, mine.site.id)).resolves.toEqual({ Due: 'published' });
    await expect(statusesOf(theirs.admin, theirs.site.id)).resolves.toEqual({ Due: 'scheduled' });
  });
});
