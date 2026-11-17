import { describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { lockWebsite } from '#/modules/access.ts';
import { createPost } from '#/modules/posts/service.ts';
import { clientAs, newOrg } from '#/test/clients.ts';

const P = PERMISSIONS;

/** A post a signed-in customer sent through the website API. */
const customerPost = (orgId: string, websiteId: string, customerId: string, title: string) =>
  withOrg(orgId, async (tx) =>
    createPost(
      tx,
      await lockWebsite(tx, websiteId),
      { title, status: 'draft' },
      {
        kind: 'customer',
        id: customerId,
      },
    ),
  );

describe("a customer's posts", () => {
  it('lists them on every website the member opens, newest first', async () => {
    const orgId = newOrg();
    const admin = clientAs(orgId, { userId: 'admin' });
    const news = await admin.websites.create({ name: 'News' });
    const blog = await admin.websites.create({ name: 'Blog' });
    const first = await customerPost(orgId, news.id, 'cus-1', 'First');
    const second = await customerPost(orgId, blog.id, 'cus-1', 'Second');

    await customerPost(orgId, news.id, 'cus-2', 'Someone else');
    // A member whose id happens to match is not the customer.
    await clientAs(orgId, { userId: 'cus-1' }).posts.create({ websiteId: news.id, title: 'Mine' });

    await expect(admin.posts.ofCustomer({ customerId: 'cus-1' })).resolves.toMatchObject({
      totalCount: 2,
      totalCapped: false,
      pageInfo: { hasNextPage: false, hasPreviousPage: false },
      data: [
        expect.objectContaining({ id: second.id, websiteName: 'Blog', title: 'Second' }),
        expect.objectContaining({ id: first.id, websiteName: 'News', status: 'draft' }),
      ],
    });
  });

  it('leaves out websites the member is not assigned to', async () => {
    const orgId = newOrg();
    const admin = clientAs(orgId, { userId: 'admin' });
    const open = await admin.websites.create({ name: 'Open' });
    const closed = await admin.websites.create({ name: 'Closed', accessPolicy: 'assigned' });
    const shown = await customerPost(orgId, open.id, 'cus-1', 'Shown');

    await customerPost(orgId, closed.id, 'cus-1', 'Hidden');

    const editor = clientAs(orgId, { permissions: [P.view, P.allAuthors] });

    await expect(editor.posts.ofCustomer({ customerId: 'cus-1' })).resolves.toMatchObject({
      totalCount: 1,
      data: [{ id: shown.id }],
    });
  });

  it("shows another organisation's customer posts to no one", async () => {
    const orgId = newOrg();
    const site = await clientAs(orgId).websites.create({ name: 'Theirs' });

    await customerPost(orgId, site.id, 'cus-1', 'Theirs');

    await expect(
      clientAs(newOrg()).posts.ofCustomer({ customerId: 'cus-1' }),
    ).resolves.toMatchObject({ data: [], totalCount: 0 });
  });

  it('needs post.view and all_authors', async () => {
    const orgId = newOrg();

    await expect(
      clientAs(orgId, { permissions: [] }).posts.ofCustomer({ customerId: 'cus-1' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      clientAs(orgId, { permissions: [P.view] }).posts.ofCustomer({ customerId: 'cus-1' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
