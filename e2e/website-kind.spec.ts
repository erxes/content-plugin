import { expect, expectAccessible, newWebsite, test } from './fixtures.ts';

test('a company website leaves out the newsroom, and turning it into a news website brings it in', async ({
  page,
  errors,
  content,
}) => {
  const { website } = await newWebsite(content, 'Company');
  const cms = `/content/cms/${website.id}`;
  const sidebar = page.getByRole('complementary');

  await content.posts.create({ websiteId: website.id, title: 'About us', status: 'draft' });

  await page.goto(`${cms}/posts`);
  await expect(page.getByRole('row').filter({ hasText: 'About us' })).toContainText('Draft');
  await expect(sidebar.getByRole('link', { name: 'Categories' })).toBeVisible();
  await expect(sidebar.getByRole('link', { name: 'For review' })).toHaveCount(0);

  // The report: its figures, the views and the most read posts, without the newsroom's pages.
  await page.goto(`${cms}/reports`);
  await expect(page.getByText('Posts published', { exact: true })).toBeVisible();
  await expect(sidebar.getByRole('link', { name: 'Writers' })).toHaveCount(0);
  await expectAccessible(page);

  // A newsroom's page sends a company's website back to what it has.
  await page.goto(`${cms}/review`);
  await expect(page).toHaveURL(`${cms}/posts`);
  await page.goto(`${cms}/reports/writers`);
  await expect(page).toHaveURL(`${cms}/reports`);

  await page.goto(`${cms}/settings/posts`);
  await expect(page.getByRole('combobox', { name: 'Posts per page', exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Dateline', exact: true })).toHaveCount(0);

  await page.goto(`${cms}/settings/details`);
  await page.getByRole('combobox', { name: 'Website type', exact: true }).click();
  await page.getByRole('option', { name: 'News website', exact: true }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();

  await page.goto(`${cms}/posts`);
  await expect(sidebar.getByRole('link', { name: 'For review' })).toBeVisible();
  await page.goto(`${cms}/settings/posts`);
  await expect(page.getByRole('textbox', { name: 'Dateline', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
