import { coreClient, expect, expectAccessible, newWebsite, test } from './fixtures.ts';

const PASSWORD = `Mm-${crypto.randomUUID()}-1`;

test('the activity log says what changed, who did it, and opens the record', async ({
  page,
  content,
}) => {
  const { website } = await newWebsite(content, 'Activity');
  const tag = await content.tags.create({ websiteId: website.id, name: 'Vote' });

  await content.tags.update({ id: tag.id, name: 'Election' });
  await content.pages.create({ websiteId: website.id, name: 'About us' });

  await page.goto(`/content/cms/${website.id}/posts`);
  await page.getByRole('link', { name: 'Activity log', exact: true }).click();

  const created = page.getByRole('row').filter({ hasText: 'About us' });

  await expect(created).toContainText('Created');
  await expect(created).toContainText('Page');

  const change = page.getByRole('row').filter({ hasText: 'Name: Vote → Election' });

  await expect(change).toContainText('Changed');
  await expectAccessible(page);

  await change.getByRole('button', { name: 'Election', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Election');
});

test('a role shows or hides the activity log', async ({ page, browser, baseURL, api, content }) => {
  const { website } = await newWebsite(content, 'Log right');
  const base = `/content/cms/${website.id}`;

  // Named without Latin letters: `mongolian.spec.ts` reads the Members page for leftover English.
  const digits = String(crypto.getRandomValues(new Uint32Array(1))[0]);
  const email = `${digits}@e2e.test`;

  const { id: userId } = await api.users.invite({
    email,
    password: PASSWORD,
    fullName: `Сараа ${digits}`,
    role: 'member',
  });

  const role = await content.roles.create({ name: digits, permissions: ['content.post.view'] });

  await content.team.set({ userId, roleId: role.id });

  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const core = coreClient(context.request, baseURL);

  await core.auth.signIn({ email, password: PASSWORD });
  await core.auth.onboarded({ language: 'en' });

  const theirs = await context.newPage();
  const link = theirs.getByRole('link', { name: 'Activity log', exact: true });

  await theirs.goto(`${base}/posts`);
  await expect(theirs.getByRole('link', { name: 'Pages', exact: true })).toBeVisible();
  await expect(link).toBeHidden();

  await page.goto(`${base}/settings/roles`);

  const right = page.getByRole('checkbox', { name: `${digits}: View the activity log` });

  await expect(right).not.toBeChecked();
  await right.click();
  await expect(right).toBeChecked();
  await expect(right).toBeEnabled();

  await theirs.reload();
  await link.click();
  await expect(theirs.getByRole('row').filter({ hasText: website.name })).not.toHaveCount(0);
  await context.close();
});
