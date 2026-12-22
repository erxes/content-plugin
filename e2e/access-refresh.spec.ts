import { coreClient, expect, test } from './fixtures.ts';
import { WEBSITE } from './owner.ts';

test('an open websites page picks up a new content role on return', async ({
  browser,
  baseURL,
  api,
  content,
}) => {
  const { roles } = await content.roles.list({});
  const role = roles.find((item) => item.key === 'ad_manager');

  if (!role) throw new Error('Missing Ad manager');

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

    const page = await context.newPage();

    await page.goto('/content/cms');
    await expect(page.getByText('You do not have access to this page')).toBeVisible();
    await content.team.set({ userId, roleId: role.id, languages: [] });
    await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')));
    await expect(page.getByRole('link', { name: WEBSITE.name }).first()).toBeVisible();
    await expect(page.getByText('You do not have access to this page')).toBeHidden();
  } finally {
    await context.close();
  }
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
