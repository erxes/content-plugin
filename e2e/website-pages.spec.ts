import type { APIRequestContext } from '@playwright/test';
import { z } from 'zod';
import { expect, expectAccessible, newWebsite, portalTokenOf, test } from './fixtures.ts';

const PublicPages = z.array(z.object({ name: z.string() }));

/** The names of the pages the website API shows, as a site's server reads them with its portal's token. */
const publicPages = async (
  request: APIRequestContext,
  pluginURL: string,
  token: string,
  language?: string,
) => {
  const query = language ? `?language=${language}` : '';

  const response = await request.get(`${pluginURL}/public/v1/pages${query}`, {
    headers: { 'x-portal-token': token },
  });

  expect(response.status()).toBe(200);

  return PublicPages.parse(await response.json()).map((page) => page.name);
};

test('a new page is a draft, off the website until it is published from the list', async ({
  page,
  errors,
  api,
  content,
  pluginURL,
}) => {
  const { website } = await newWebsite(content, 'Pages');
  const token = await portalTokenOf(api, content, website.id);

  await content.pages.create({ websiteId: website.id, name: 'About', status: 'published' });

  await page.goto(`/content/cms/${website.id}/pages/detail`);
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Opening hours');
  await expect(page.getByRole('combobox', { name: 'Status', exact: true })).toHaveText('Draft');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/content/cms/${website.id}/pages/detail/`));

  await expect(publicPages(page.request, pluginURL, token)).resolves.toEqual(['About']);

  await page.goto(`/content/cms/${website.id}/pages`);

  const row = page.getByRole('row', { name: /Opening hours/u });

  await expect(row).toContainText('Draft');
  await row.getByRole('button', { name: 'Actions for Opening hours' }).click();
  await page.getByRole('option', { name: 'Publish' }).click();
  // The list shows the change without a reload.
  await expect(row).toContainText('Published');
  await expectAccessible(page);

  await expect(publicPages(page.request, pluginURL, token)).resolves.toEqual([
    'Opening hours',
    'About',
  ]);
  expect(errors).toEqual([]);
});

test("a page's translation is saved in its editor and read in that language", async ({
  page,
  errors,
  api,
  content,
  pluginURL,
}) => {
  const { website } = await newWebsite(content, 'Languages');
  const token = await portalTokenOf(api, content, website.id);

  await content.websites.update({ id: website.id, languages: ['en', 'mn'] });

  const about = await content.pages.create({
    websiteId: website.id,
    name: 'About',
    status: 'published',
  });

  await page.goto(`/content/cms/${website.id}/pages/detail/${about.id}`);

  const mongolian = page.locator('#translation-mn-title');
  const save = page.getByRole('button', { name: 'Save translations' });

  // The translations' own Discard: off until there is an edit, and again once it is saved.
  const discard = page
    .locator('form')
    .filter({ has: save })
    .getByRole('button', { name: 'Discard' });

  await expect(discard).toBeDisabled();
  await mongolian.fill('Бидний тухай');
  await expectAccessible(page);
  await save.click();
  await expect(discard).toBeDisabled();

  await expect(publicPages(page.request, pluginURL, token, 'mn')).resolves.toEqual([
    'Бидний тухай',
  ]);
  await expect(publicPages(page.request, pluginURL, token)).resolves.toEqual(['About']);

  // What was saved is what the editor shows after a reload.
  await page.reload();
  await expect(mongolian).toHaveValue('Бидний тухай');
  expect(errors).toEqual([]);
});
