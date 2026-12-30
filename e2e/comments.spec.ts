import { expect, expectAccessible, newWebsite, portalTokenOf, test } from './fixtures.ts';

test("a visitor's comment waits, a member answers it, and the website shows both", async ({
  page,
  api,
  content,
  pluginURL,
}) => {
  const { website } = await newWebsite(content, 'Comments');

  await page.goto(`/content/cms/${website.id}/settings/posts`);

  // Comments are off until the website takes them, and its page is out of the sidebar.
  await page.getByRole('switch', { name: 'Allow comments' }).click();
  await page.getByRole('switch', { name: 'Comment without signing in' }).click();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect
    .poll(async () => (await content.websites.get({ id: website.id })).guestComments)
    .toBe(true);

  const post = await content.posts.create({
    websiteId: website.id,
    title: 'Bridge opens',
    status: 'published',
  });

  const headers = { 'x-portal-token': await portalTokenOf(api, content, website.id) };
  const comments = `${pluginURL}/portal/v1/posts/${post.id}/comments`;

  const sent = await page.request.post(comments, {
    headers,
    data: { name: 'Bat', content: 'When does it open?' },
  });

  expect(sent.ok(), await sent.text()).toBe(true);

  await page.goto(`/content/cms/${website.id}/posts`);
  await page.getByRole('link', { name: 'Comments', exact: true }).click();

  const row = page.getByRole('row').filter({ hasText: 'When does it open?' });

  await expect(row).toContainText('Pending');
  await expect(row).toContainText('Bat');
  await expect(row).toContainText('Bridge opens');
  await expectAccessible(page);

  await row.getByRole('button', { name: 'When does it open?', exact: true }).click();
  await page.getByRole('textbox', { name: 'Reply' }).fill('On Monday.');
  await expectAccessible(page);
  await page.getByRole('dialog').getByRole('button', { name: 'Reply', exact: true }).click();

  await expect(row).toContainText('Approved');
  await expect(page.getByRole('row').filter({ hasText: 'On Monday.' })).toContainText('Approved');

  const shown = await (await page.request.get(comments, { headers })).text();

  expect(shown).toContain('When does it open?');
  expect(shown).toContain('On Monday.');
});
