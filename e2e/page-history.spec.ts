import { expect, expectAccessible, newWebsite, test } from './fixtures.ts';

test('a page keeps its versions, and one of them comes back with its text and blocks', async ({
  page,
  content,
}) => {
  const { website } = await newWebsite(content, 'Page history');
  const block = { id: 'b1', type: 'text', name: 'Intro', order: 0 };

  const about = await content.pages.create({
    websiteId: website.id,
    name: 'About us',
    pageItems: [{ ...block, content: 'We print books' }],
  });

  await content.pages.update({
    id: about.id,
    name: 'About the company',
    pageItems: [{ ...block, content: 'We print newspapers' }],
  });

  await page.goto(`/content/cms/${website.id}/pages/detail/${about.id}`);

  const name = page.getByRole('textbox', { name: 'Name', exact: true });

  await expect(name).toHaveValue('About the company');
  await page.getByRole('tab', { name: 'History', exact: true }).click();
  await expectAccessible(page);

  await page.getByRole('listitem').getByRole('button').last().click();

  const version = page.getByRole('dialog');

  await expect(version).toContainText('We print books');
  await expectAccessible(page);
  await version.getByRole('button', { name: 'Restore this version' }).click();
  await expect(name).toHaveValue('About us');

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect
    .poll(async () => (await content.pages.get({ id: about.id })).page.name)
    .toBe('About us');
});

test("a page's search text is typed in its SEO tab", async ({ page, content }) => {
  const { website } = await newWebsite(content, 'Page SEO');
  const about = await content.pages.create({ websiteId: website.id, name: 'About us' });

  await page.goto(`/content/cms/${website.id}/pages/detail/${about.id}`);
  await page.getByRole('tab', { name: 'SEO', exact: true }).click();

  const seoTitle = page.getByRole('textbox', { name: 'SEO title' });

  await expect(seoTitle).toHaveValue('About us');
  await seoTitle.fill('About our print shop');
  await page.getByRole('textbox', { name: 'Keywords' }).fill('print, books');
  await expectAccessible(page);

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect
    .poll(async () => {
      const { page: saved } = await content.pages.get({ id: about.id });

      return [saved.seoTitle, saved.seoKeywords];
    })
    .toEqual(['About our print shop', ['print', 'books']]);
});
