import type * as Sdk from '@erxes/plugin-sdk';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { PERMISSIONS as P } from '#/core.ts';
import { sendReviewNotice } from '#/modules/reviews/notices.ts';
import { inOrder } from '#/sequence.ts';
import { clientAs, jobsOf, newOrg } from '#/test/clients.ts';
import { seatTeam, type Team } from '#/test/team.ts';

/** Core's team and inbox: who holds which action, and each notification sent. */
const team = vi.hoisted((): Team => ({ members: [], sent: [] }));

vi.mock('#/core.ts', async (importOriginal) =>
  (await import('#/test/team.ts')).coreWithTeam(importOriginal, team),
);

vi.mock('@erxes/plugin-sdk', async (importOriginal) =>
  (await import('#/test/portals.ts')).sdkStandIn(await importOriginal<typeof Sdk>()),
);

const WRITER = [P.view, P.submit, P.edit, P.allLanguages];
const EDITOR = [P.view, P.publish, P.edit, P.approve, P.allAuthors, P.allLanguages];

beforeEach(() => {
  team.sent = [];
  team.members = [
    { id: 'writer', role: 'member', permissions: WRITER },
    { id: 'editor', role: 'member', permissions: EDITOR },
    // Approves, but works on their own posts only: they could not open the request.
    { id: 'own-only', role: 'member', permissions: [P.view, P.approve] },
    { id: 'boss', role: 'owner', permissions: [] },
  ];
});

/** Runs the review notices queued since the last run, as core delivers them. */
const deliver = async (orgId: string, done: { count: number }) => {
  const jobs = (await jobsOf(orgId)).filter((job) => job.name === 'posts.review-notice');

  await inOrder(jobs.slice(done.count), (job) => sendReviewNotice(orgId, job.payload));

  done.count = jobs.length;
};

const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId, { userId: 'admin' });
  const writer = clientAs(orgId, { userId: 'writer', permissions: WRITER });
  const editor = clientAs(orgId, { userId: 'editor', permissions: EDITOR });
  const site = await admin.websites.create({ name: 'News', kind: 'news' });
  await seatTeam(admin, team);
  const draft = await writer.posts.create({ websiteId: site.id, title: 'Flood in the north' });

  return { orgId, admin, writer, editor, site, draft, done: { count: 0 } };
};

describe('asking for a review', () => {
  it('puts the draft in the editors’ queue and tells the editors who can publish it', async () => {
    const { orgId, writer, editor, site, draft, done } = await setup();

    expect(draft.status).toBe('draft');

    const requested = await writer.reviews.request({ id: draft.id });
    expect(requested).toMatchObject({ reviewRequestedBy: 'writer', reviewNote: '' });
    expect(requested.reviewRequestedAt).not.toBeNull();

    // Asking again changes nothing.
    await expect(writer.reviews.request({ id: draft.id })).resolves.toMatchObject({
      reviewRequestedAt: requested.reviewRequestedAt,
    });

    const queue = await editor.posts.list({ websiteId: site.id, inReview: true });
    expect(queue.posts.map((post) => post.id)).toEqual([draft.id]);
    await expect(editor.reviews.count({ websiteId: site.id })).resolves.toEqual({ count: 1 });

    await deliver(orgId, done);

    expect(team.sent).toHaveLength(1);
    expect(team.sent[0]).toMatchObject({
      userIds: ['editor', 'boss'],
      kind: 'content.post.review_requested',
      title: 'Review requested: Flood in the north',
      link: `/content/cms/${site.id}/posts/detail/${draft.id}`,
      actorUserId: 'writer',
      data: {
        text: { title: 'Review requested: {{title}}', values: { title: 'Flood in the north' } },
      },
    });
  });

  it('reaches only the editors assigned to a website that is not open to all', async () => {
    const { orgId, admin, writer, site, draft, done } = await setup();

    await admin.websites.update({
      id: site.id,
      accessPolicy: 'assigned',
      memberIds: ['writer', 'own-only'],
    });
    await writer.reviews.request({ id: draft.id });
    await deliver(orgId, done);

    expect(team.sent[0]?.userIds).toEqual(['boss']);
  });

  it('is only for drafts, and a writer can take it back before anyone is told', async () => {
    const { orgId, writer, editor, site, draft, done } = await setup();

    await writer.reviews.request({ id: draft.id });
    await expect(writer.reviews.withdraw({ id: draft.id })).resolves.toMatchObject({
      reviewRequestedAt: null,
    });
    await deliver(orgId, done);
    expect(team.sent).toEqual([]);
    await expect(editor.reviews.count({ websiteId: site.id })).resolves.toEqual({ count: 0 });

    await editor.posts.update({ id: draft.id, status: 'published' });
    await expect(writer.reviews.request({ id: draft.id })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
  });

  it('can be taken back only by its writer or an editor', async () => {
    const { orgId, writer, draft } = await setup();

    const colleague = clientAs(orgId, {
      userId: 'colleague',
      permissions: [...WRITER, P.allAuthors],
    });

    await writer.reviews.request({ id: draft.id });

    await expect(colleague.reviews.withdraw({ id: draft.id })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });
});

describe('an editor’s decision', () => {
  it('publishing ends the review and tells the writer', async () => {
    const { orgId, writer, editor, site, draft, done } = await setup();

    await writer.reviews.request({ id: draft.id });
    await deliver(orgId, done);
    team.sent = [];

    const published = await editor.posts.update({ id: draft.id, status: 'published' });
    expect(published).toMatchObject({ status: 'published', reviewRequestedAt: null });
    await expect(editor.reviews.count({ websiteId: site.id })).resolves.toEqual({ count: 0 });

    await deliver(orgId, done);
    expect(team.sent).toEqual([
      expect.objectContaining({
        userIds: ['writer'],
        kind: 'content.post.review_approved',
        title: 'Approved: Flood in the north',
        actorUserId: 'editor',
      }),
    ]);
  });

  it('publishing from the list ends the review too', async () => {
    const { orgId, writer, editor, draft, done } = await setup();

    await writer.reviews.request({ id: draft.id });
    await editor.posts.setStatus({ ids: [draft.id], status: 'published' });
    await deliver(orgId, done);

    expect(team.sent.map((notice) => notice.kind)).toContain('content.post.review_approved');
    await expect(writer.posts.get({ id: draft.id })).resolves.toMatchObject({
      post: { reviewRequestedAt: null },
    });
  });

  it('sending back keeps it a draft with the editor’s note, and tells the writer', async () => {
    const { orgId, writer, editor, draft, done } = await setup();

    await writer.reviews.request({ id: draft.id });

    await expect(writer.reviews.sendBack({ id: draft.id, note: 'Fine' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });

    const returned = await editor.reviews.sendBack({
      id: draft.id,
      note: 'Add a quote from the mayor.',
    });

    expect(returned).toMatchObject({
      status: 'draft',
      reviewRequestedAt: null,
      reviewNote: 'Add a quote from the mayor.',
    });

    await deliver(orgId, done);
    expect(team.sent.at(-1)).toMatchObject({
      userIds: ['writer'],
      kind: 'content.post.review_returned',
      title: 'Sent back for changes: Flood in the north',
      body: 'Add a quote from the mayor.',
    });

    // Asking again clears the note.
    await expect(writer.reviews.request({ id: draft.id })).resolves.toMatchObject({
      reviewNote: '',
    });
  });

  it('cannot send back a post that is not waiting', async () => {
    const { editor, draft } = await setup();

    await expect(editor.reviews.sendBack({ id: draft.id, note: 'No' })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
  });
});

const staged = (stage: string) =>
  JSON.stringify({ match: 'all', rules: [{ path: 'subject.stage', op: 'eq', value: stage }] });

describe('the newsroom’s stages', () => {
  it('follows a draft from new to sent, accepted, published and the Trash', async () => {
    const { orgId, writer, editor, site, draft, done } = await setup();
    const stageOf = async () => (await editor.posts.get({ id: draft.id })).post.stage;

    const inStage = async (stage: string) =>
      (await editor.posts.list({ websiteId: site.id, filter: staged(stage) })).posts.map(
        (post) => post.id,
      );

    expect(draft.stage).toBe('new');
    await expect(inStage('new')).resolves.toEqual([draft.id]);

    await writer.reviews.request({ id: draft.id });
    expect(await stageOf()).toBe('sent');

    const accepted = await editor.reviews.accept({ id: draft.id });
    expect(accepted).toMatchObject({ stage: 'accepted', reviewerId: 'editor' });
    await deliver(orgId, done);
    expect(team.sent.at(-1)).toMatchObject({
      userIds: ['writer'],
      kind: 'content.post.review_accepted',
      title: 'Accepted: Flood in the north',
    });

    // Taken on, the writer can no longer take it back.
    await expect(writer.reviews.withdraw({ id: draft.id })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });

    await editor.posts.update({ id: draft.id, status: 'published' });
    expect(await stageOf()).toBe('published');

    await editor.posts.update({ id: draft.id, status: 'draft' });
    expect(await stageOf()).toBe('unpublished');

    await clientAs(orgId, { userId: 'admin' }).posts.remove({ id: draft.id });
    await expect(inStage('deleted')).resolves.toEqual([draft.id]);
    await expect(inStage('unpublished')).resolves.toEqual([]);
  });

  it('calls a draft sent back, or taken back, unpublished, never new again', async () => {
    const { writer, editor, site } = await setup();
    const returned = await writer.posts.create({ websiteId: site.id, title: 'Returned' });
    const withdrawn = await writer.posts.create({ websiteId: site.id, title: 'Withdrawn' });

    await writer.reviews.request({ id: returned.id });
    await writer.reviews.request({ id: withdrawn.id });
    await editor.reviews.sendBack({ id: returned.id, note: 'Shorter' });
    await writer.reviews.withdraw({ id: withdrawn.id });

    const stages = await Promise.all(
      [returned, withdrawn].map(async (post) => (await writer.posts.get({ id: post.id })).post),
    );

    expect(stages.map((post) => post.stage)).toEqual(['unpublished', 'unpublished']);
    expect(stages.map((post) => post.reviewerId)).toEqual([null, null]);
  });
});

describe('sending to one editor', () => {
  it('leaves out an editor the website limits to other post types', async () => {
    const { orgId, admin, writer, site, draft, done } = await setup();

    const video = await admin.postTypes.create({
      websiteId: site.id,
      code: 'video',
      label: 'Video',
      pluralLabel: 'Videos',
    });

    await admin.postTypeAccess.set({ websiteId: site.id, userId: 'editor', typeIds: [video.id] });

    const editorsFor = async (type: string) =>
      (await writer.reviews.editors({ websiteId: site.id, type })).userIds;

    await expect(editorsFor('post')).resolves.toEqual(['boss']);
    await expect(editorsFor('video')).resolves.toEqual(['editor', 'boss']);
    await expect(
      writer.reviews.request({ id: draft.id, reviewerId: 'editor' }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });

    await writer.reviews.request({ id: draft.id });
    await deliver(orgId, done);
    expect(team.sent.map((notice) => notice.userIds)).toEqual([['boss']]);
  });

  it('lists the website’s editors, and shows the post only in that editor’s queue', async () => {
    const { orgId, admin, writer, editor, site, draft, done } = await setup();
    team.members.push({ id: 'second', role: 'member', permissions: EDITOR });
    await seatTeam(admin, team);
    const second = clientAs(orgId, { userId: 'second', permissions: EDITOR });

    await expect(writer.reviews.editors({ websiteId: site.id })).resolves.toEqual({
      userIds: ['editor', 'second', 'boss'],
    });
    await expect(
      writer.reviews.request({ id: draft.id, reviewerId: 'own-only' }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });

    await writer.reviews.request({ id: draft.id, reviewerId: 'second' });
    await deliver(orgId, done);
    expect(team.sent.map((notice) => notice.userIds)).toEqual([['second']]);

    const queue = async (client: typeof editor) =>
      (await client.posts.list({ websiteId: site.id, inReview: true })).posts.map(
        (post) => post.id,
      );

    await expect(queue(second)).resolves.toEqual([draft.id]);
    await expect(queue(writer)).resolves.toEqual([draft.id]);
    await expect(queue(editor)).resolves.toEqual([]);
    await expect(editor.reviews.count({ websiteId: site.id })).resolves.toEqual({ count: 0 });

    // To the other editors it does not exist.
    await expect(editor.reviews.accept({ id: draft.id })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(editor.reviews.sendBack({ id: draft.id, note: 'No' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(second.reviews.accept({ id: draft.id })).resolves.toMatchObject({
      stage: 'accepted',
    });
  });

  it('lets any editor take on a post sent to every editor, which then is theirs', async () => {
    const { orgId, writer, editor, site, draft } = await setup();

    await writer.reviews.request({ id: draft.id });
    await editor.reviews.accept({ id: draft.id });

    const others = await clientAs(orgId, { userId: 'boss' }).posts.list({
      websiteId: site.id,
      inReview: true,
    });

    expect(others.posts).toEqual([]);
  });
});
