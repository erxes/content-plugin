import { expect, expectAccessible, newWebsite, portalTokenOf, test } from './fixtures.ts';

test('an old address is sent to a new one, from the settings', async ({
  page,
  api,
  content,
  pluginURL,
}) => {
  const { website } = await newWebsite(content, 'Redirects');

  await page.goto(`/content/cms/${website.id}/settings/redirects`);
  await expect(page.getByText('No redirects yet')).toBeVisible();
  await expectAccessible(page);

  await page.getByRole('button', { name: 'New redirect', exact: true }).first().click();
  await page.getByRole('textbox', { name: 'Old address' }).fill('/2019/about');
  await page.getByRole('textbox', { name: 'Opens' }).fill('/about');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Create redirect' }).click();

  const row = page.getByRole('row').filter({ hasText: '/2019/about' });

  await expect(row).toContainText('/about');

  const found = await page.request.get(
    `${pluginURL}/portal/v1/redirects?path=${encodeURIComponent('/2019/about')}`,
    { headers: { 'x-portal-token': await portalTokenOf(api, content, website.id) } },
  );

  expect(await found.text()).toContain('"/about"');
});
