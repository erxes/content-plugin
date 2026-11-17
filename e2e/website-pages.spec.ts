import type { APIRequestContext } from '@playwright/test';
import { z } from 'zod';
import { expect, expectAccessible, newWebsite, test } from './fixtures.ts';

const PublicPages = z.array(z.object({ name: z.string() }));

/** The names of the pages the website API shows, as a site reads them with its key. */
const publicPages = async (request: APIRequestContext, pluginURL: string, key: string) => {
  const response = await request.get(`${pluginURL}/public/v1/pages`, {
    headers: { 'x-api-key': key },
  });

  expect(response.status()).toBe(200);

  return PublicPages.parse(await response.json()).map((page) => page.name);
};

test('a new page is a draft, off the website until it is published from the list', async ({
  page,
  errors,
  content,
  pluginURL,
}) => {
  const { website, key } = await newWebsite(content, 'Pages');

  await content.pages.create({ websiteId: website.id, name: 'About', status: 'published' });

  await page.goto(`/content/cms/${website.id}/pages/detail`);
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Opening hours');
  await expect(page.getByRole('combobox', { name: 'Status', exact: true })).toHaveText('Draft');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/content/cms/${website.id}/pages/detail/`));

  await expect(publicPages(page.request, pluginURL, key)).resolves.toEqual(['About']);

  await page.goto(`/content/cms/${website.id}/pages`);

  const row = page.getByRole('row', { name: /Opening hours/u });

  await expect(row).toContainText('Draft');
  await row.getByRole('button', { name: 'Actions for Opening hours' }).click();
  await page.getByRole('option', { name: 'Publish' }).click();
  // The list shows the change without a reload.
  await expect(row).toContainText('Published');
  await expectAccessible(page);

  await expect(publicPages(page.request, pluginURL, key)).resolves.toEqual([
    'Opening hours',
    'About',
  ]);
  expect(errors).toEqual([]);
});
