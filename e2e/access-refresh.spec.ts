import type { Page } from '@playwright/test';
import { coreClient, expect, newWebsite, pluginClient, test as base } from './fixtures.ts';
import { WEBSITE } from './owner.ts';

const test = base.extend<{ member: { page: Page; userId: string } }>({
  member: async ({ browser, baseURL, api }, use) => {
    const email = `${crypto.getRandomValues(new Uint32Array(1))[0]}@e2e.test`;
    const password = `Mm-${crypto.randomUUID()}-1`;

    const { id: userId } = await api.users.invite({
      email,
      password,
      fullName: 'Сараа',
      role: 'member',
    });

    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });

    try {
      const core = coreClient(context.request, baseURL);

      await core.auth.signIn({ email, password });
      await core.auth.onboarded({ language: 'en' });

      await use({ page: await context.newPage(), userId });
    } finally {
      await context.close();
    }
  },
});

test('an open websites page picks up a new content role on return', async ({
  member: { page, userId },
  content,
}) => {
  const { roles } = await content.roles.list({});
  const role = roles.find((item) => item.key === 'ad_manager');

  if (!role) throw new Error('Missing Ad manager');

  await page.goto('/content/cms');
  await expect(page.getByText('You do not have access to this page')).toBeVisible();
  await content.team.set({ userId, roleId: role.id, languages: [] });
  await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByRole('link', { name: WEBSITE.name }).first()).toBeVisible();
  await expect(page.getByText('You do not have access to this page')).toBeHidden();
});

test('a failed permission request can be retried without a role change', async ({ page }) => {
  await page.route('**/rpc/me', (route) =>
    route.fulfill({ contentType: 'application/json', body: '{' }),
  );
  await page.goto('/content/cms');
  await expect(page.getByText('Could not check your access')).toBeVisible();
  await expect(page.getByText('You do not have access to this page')).toBeHidden();
  await page.unroute('**/rpc/me');
  await page.getByRole('button', { name: 'Check access again' }).click();
  await expect(page.getByRole('link', { name: WEBSITE.name }).first()).toBeVisible();
});

test('a writer opening a saved Roles URL lands on posts without gaining team access', async ({
  member: { page, userId },
  content,
  baseURL,
  pluginURL,
}) => {
  const { roles } = await content.roles.list({});
  const role = roles.find((item) => item.key === 'writer_direct');

  if (!role) throw new Error('Missing direct writer');

  const { website } = await newWebsite(content, 'Writer', { kind: 'news' });

  await content.team.set({ userId, roleId: role.id, languages: [] });
  await page.goto(`/content/cms/${website.id}/settings/roles`);
  await expect(page).toHaveURL(`/content/cms/${website.id}/posts`);
  await page.locator('a', { hasText: 'New post' }).first().click();
  await expect(page.getByRole('textbox', { name: 'Title', exact: true })).toBeVisible();

  const writer = await pluginClient(page.request, baseURL, pluginURL);

  await expect(writer.roles.list({})).rejects.toMatchObject({ status: 403 });
});
