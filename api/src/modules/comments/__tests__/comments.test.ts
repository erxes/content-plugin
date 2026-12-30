import type * as Sdk from '@erxes/plugin-sdk';
import { describe, expect, it, vi } from 'vite-plus/test';
import type * as CoreModule from '#/core.ts';
import { applyCustomerEvent } from '#/modules/customer-events.ts';
import { clientAs, eventsOf } from '#/test/clients.ts';
import { delivered } from '#/test/delivered.ts';
import { z } from 'zod';
import { portalApi, siteOnPortal } from '#/test/portal-api.ts';

vi.mock('#/core.ts', async (importOriginal) => {
  const { portalsStandIn } = await import('#/test/portals.ts');

  return {
    ...(await importOriginal<typeof CoreModule>()),
    core: {
      forOrg: () => ({
        portals: portalsStandIn,
        customers: { get: async () => ({ firstName: 'Ann', lastName: 'Lee' }) },
      }),
    },
  };
});

vi.mock('@erxes/plugin-sdk', async (importOriginal) =>
  (await import('#/test/portals.ts')).sdkStandIn(await importOriginal<typeof Sdk>()),
);

const call = portalApi();

/** A website that takes comments, with a published post. */
const setup = async (settings: { commentApproval?: boolean; guestComments?: boolean } = {}) => {
  const site = await siteOnPortal();

  await site.admin.websites.update({ id: site.site.id, allowComments: true, ...settings });

  const post = await site.admin.posts.create({
    websiteId: site.site.id,
    title: 'Budget',
    status: 'published',
  });

  const { portalId } = await site.admin.websites.signIn({ id: site.site.id });
  const signedIn = { authorization: `Bearer ${site.orgId}|cus-ann|${portalId}` };

  const comment = (body: Record<string, string>, headers: Record<string, string> = {}) =>
    call(site.token, `/posts/${post.id}/comments`, { method: 'POST', body, headers });

  const shown = () => call(site.token, `/posts/${post.id}/comments`);

  return { ...site, post, signedIn, comment, shown };
};

const idOf = (answer: { body: unknown }) => z.object({ id: z.string() }).parse(answer.body).id;

describe('comments', () => {
  it("shows a customer's comment once a moderator approves it", async () => {
    const { orgId, admin, site, token, post, signedIn, comment, shown } = await setup();
    const sent = await comment({ content: 'Good news' }, signedIn);

    expect(sent).toMatchObject({
      status: 200,
      body: { status: 'pending', authorName: 'Ann Lee', authorKind: 'customer' },
    });
    await expect(shown()).resolves.toMatchObject({ body: { comments: [], totalCount: 0 } });
    await expect(admin.comments.pending({ websiteId: site.id })).resolves.toEqual({ count: 1 });

    await admin.comments.setStatus({ ids: [idOf(sent)], status: 'approved' });

    await expect(shown()).resolves.toMatchObject({
      body: { comments: [{ content: 'Good news', authorName: 'Ann Lee' }], totalCount: 1 },
    });
    await expect(call(token, `/posts/${post.id}`)).resolves.toMatchObject({
      body: { commentsOpen: true, commentCount: 1 },
    });
    expect((await eventsOf(orgId)).at(-1)).toMatchObject({
      type: 'content.post.commented',
      payload: { postId: post.id, commentId: idOf(sent) },
    });
  });

  it('takes a visitor without an account only when the website lets them, and hides their email', async () => {
    const closed = await setup({ commentApproval: false });
    const guest = { content: 'Hello', name: 'Bold', email: 'bold@example.com' };

    await expect(closed.comment(guest)).resolves.toMatchObject({ status: 401 });

    const open = await setup({ commentApproval: false, guestComments: true });

    await expect(open.comment({ content: 'Hello' })).resolves.toMatchObject({ status: 400 });
    await expect(open.comment(guest)).resolves.toMatchObject({
      status: 200,
      body: { status: 'approved', authorName: 'Bold' },
    });
    // The same again, as from a double click.
    await expect(open.comment(guest)).resolves.toMatchObject({ status: 409 });

    const { body } = await open.shown();

    expect(body).toMatchObject({ totalCount: 1 });
    expect(JSON.stringify(body)).not.toContain('bold@example.com');
  });

  it('keeps a comment full of links back as spam, without telling its sender', async () => {
    const { admin, site, comment, shown } = await setup({
      commentApproval: false,
      guestComments: true,
    });

    await expect(
      comment({ name: 'Bot', content: 'http://a.example http://b.example http://c.example' }),
    ).resolves.toMatchObject({ body: { status: 'pending' } });
    await expect(shown()).resolves.toMatchObject({ body: { totalCount: 0 } });
    await expect(admin.comments.list({ websiteId: site.id })).resolves.toMatchObject({
      comments: [{ status: 'spam', postTitle: 'Budget' }],
    });
  });

  it('puts every reply under the first comment, and deletes them with it', async () => {
    const { admin, comment, shown, signedIn } = await setup();
    const first = idOf(await comment({ content: 'Question?' }, signedIn));

    // Answering approves the comment too.
    const reply = await admin.comments.reply({ id: first, content: 'Answer' });

    await admin.comments.reply({ id: reply.id, content: 'More' });

    await expect(shown()).resolves.toMatchObject({
      body: {
        comments: [{ id: first }],
        replies: [
          { content: 'Answer', parentId: first, authorKind: 'member' },
          { content: 'More', parentId: first },
        ],
        totalCount: 1,
      },
    });

    await admin.comments.remove({ ids: [first] });
    await expect(shown()).resolves.toMatchObject({ body: { comments: [], replies: [] } });
  });

  it('closes on a post, or on the whole website', async () => {
    const { admin, site, token, post, signedIn, comment, shown } = await setup();

    await admin.posts.update({ id: post.id, commentsOpen: false });
    await expect(comment({ content: 'Late' }, signedIn)).resolves.toMatchObject({ status: 403 });
    await expect(shown()).resolves.toMatchObject({ status: 200 });

    await admin.websites.update({ id: site.id, allowComments: false });
    await expect(shown()).resolves.toMatchObject({ status: 403 });
    await expect(call(token, `/posts/${post.id}`)).resolves.toMatchObject({
      body: { commentsOpen: false, commentCount: 0 },
    });
  });

  it('is moderated only by members with the right, on posts they may see', async () => {
    const { orgId, admin, site, comment, signedIn } = await setup();
    const id = idOf(await comment({ content: 'Hi' }, signedIn));
    const own = ['content.post.view', 'content.comment.moderate'];
    const reader = clientAs(orgId, { userId: 'bob', permissions: ['content.post.view'] });
    const outsider = clientAs(orgId, { userId: 'cat', permissions: own });

    await expect(reader.comments.list({ websiteId: site.id })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(
      reader.comments.setStatus({ ids: [id], status: 'approved' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    // Sees only their own posts, and this one is another's.
    await expect(
      outsider.comments.setStatus({ ids: [id], status: 'approved' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(admin.comments.pending({ websiteId: site.id })).resolves.toEqual({ count: 1 });
  });

  it("drops a deleted customer's name and keeps their words", async () => {
    const { orgId, admin, site, comment, signedIn } = await setup();

    await comment({ content: 'Hi', email: 'ann@example.com' }, signedIn);
    await applyCustomerEvent(delivered(orgId, 'core.customer.deleted', 'cus-ann'));

    await expect(admin.comments.list({ websiteId: site.id })).resolves.toMatchObject({
      comments: [{ content: 'Hi', authorName: '', authorEmail: '', authorId: null }],
    });
  });
});
