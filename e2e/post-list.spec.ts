import { expect, expectAccessible, newWebsite, test } from './fixtures.ts';

test('the post list pages as set in settings, with categories and views, and a new post starts with a bold dateline', async ({
  page,
  content,
}) => {
  const { website } = await newWebsite(content, 'Paged', { kind: 'news' });
  const websiteId = website.id;
  const category = await content.categories.create({ websiteId, name: 'Economy' });

  await content.posts.create({ websiteId, title: 'Oldest story', categoryIds: [category.id] });

  for (let number = 2; number <= 81; number += 1) {
    await content.posts.create({ websiteId, title: `Story ${number}` });
  }

  await page.goto(`/content/cms/${websiteId}/settings/posts`);
  await page.getByRole('combobox', { name: 'Post list loads', exact: true }).click();
  await page.getByRole('option', { name: 'Page by page', exact: true }).click();
  await page.getByRole('combobox', { name: 'Posts per page', exact: true }).click();
  await page.getByRole('option', { name: '10', exact: true }).click();
  await page.getByRole('textbox', { name: 'Dateline', exact: true }).fill('Ulaanbaatar /AGENCY/.');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();

  // 81 posts, ten to a page: nine pages.
  await page.goto(`/content/cms/${websiteId}/posts`);

  const pager = page.getByRole('navigation', { name: 'Pages', exact: true });

  await expect(pager).toContainText('1–10 of 81');
  await expect(pager).toContainText('12345…9');
  await expect(pager.getByRole('button', { name: 'First page' })).toBeDisabled();
  await pager.getByRole('button', { name: '5', exact: true }).click();
  await expect(pager).toContainText('41–50 of 81');
  await expect(pager).toContainText('1…34567…9');
  await expectAccessible(page);

  await pager.getByRole('button', { name: 'Last page' }).click();
  await expect(pager).toContainText('81–81 of 81');
  await expect(pager.getByRole('button', { name: 'Last page' })).toBeDisabled();

  const row = page.getByRole('row').filter({ hasText: 'Oldest story' });

  await expect(row).toContainText('Economy');
  await expect(page.getByText('Views', { exact: true })).toBeAttached();

  await pager.getByRole('button', { name: 'First page' }).click();
  await expect(pager).toContainText('1–10 of 81');

  await page.goto(`/content/cms/${websiteId}/posts/add`);
  await expect(page.locator('strong', { hasText: 'Ulaanbaatar /AGENCY/.' })).toBeVisible();
});

test('the post list shows the newest written first, sorts by a header click, and keeps the order on the next visit', async ({
  page,
  content,
}) => {
  const { website } = await newWebsite(content, 'Sorted');
  const websiteId = website.id;

  // Written first, published last: last by default, first by publish date.
  const early = await content.posts.create({ websiteId, title: 'Written early', status: 'draft' });

  await content.posts.create({ websiteId, title: 'Banana story' });
  await content.posts.create({ websiteId, title: 'Apple story' });
  await content.posts.update({ id: early.id, status: 'published' });

  const titles = page.getByRole('row').getByRole('link', { name: /story|early/ });
  const created = page.getByRole('columnheader', { name: 'Created' });
  const published = page.getByRole('columnheader', { name: 'Published' });

  await page.goto(`/content/cms/${websiteId}/posts`);
  await expect(created).toHaveAttribute('aria-sort', 'descending');
  await expect(titles).toHaveText(['Apple story', 'Banana story', 'Written early']);

  // One click: newest published first, as the website lists them; a second, oldest first.
  await published.click();
  await expect(published).toHaveAttribute('aria-sort', 'descending');
  await expect(titles).toHaveText(['Written early', 'Apple story', 'Banana story']);
  await expectAccessible(page);
  await published.click();
  await expect(published).toHaveAttribute('aria-sort', 'ascending');
  // A third click turns it off: the list goes back to newest written first.
  await published.click();
  await expect(created).toHaveAttribute('aria-sort', 'descending');
  await published.click();
  await expect(published).toHaveAttribute('aria-sort', 'descending');

  // The order stays in this browser for the next visit.
  await page.reload();
  await expect(published).toHaveAttribute('aria-sort', 'descending');
  await expect(titles).toHaveText(['Written early', 'Apple story', 'Banana story']);
});

test('published posts open on the website only once it has an address', async ({
  page,
  content,
}) => {
  const { website } = await newWebsite(content, 'Addressless');

  const post = await content.posts.create({
    websiteId: website.id,
    title: 'Live story',
    status: 'published',
  });

  const open = page.getByRole('link', { name: 'Open on the website', exact: true });

  // No address yet: no button, and no empty column for it.
  await page.goto(`/content/cms/${website.id}/posts`);
  await expect(page.getByRole('link', { name: 'Live story' })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Open on the website' })).toHaveCount(0);
  await expect(open).toHaveCount(0);

  await content.websites.update({ id: website.id, publicUrl: 'https://news.example.test' });
  await page.reload();
  await expect(open).toHaveAttribute('href', `https://news.example.test/posts/${post.id}`);
  await expectAccessible(page);
});

test('a long name in the trash is cut off at its own column', async ({ page, content }) => {
  const { website } = await newWebsite(content, 'Long names');
  const websiteId = website.id;
  const name = 'A headline far too long for the column it is shown in '.repeat(4).trim();
  const post = await content.posts.create({ websiteId, title: name });
  const category = await content.categories.create({ websiteId, name });

  await content.posts.remove({ id: post.id });
  await content.categories.remove({ id: category.id });

  for (const list of ['posts', 'categories']) {
    await page.goto(`/content/cms/${websiteId}/trash/${list}`);

    const text = page.getByTitle(name, { exact: true });

    await expect(text).toBeVisible();

    const overflow = await text.evaluate((element) => {
      const cell = element.closest('td');

      if (!cell) throw new Error('The name is not in a table cell');

      return element.getBoundingClientRect().right - cell.getBoundingClientRect().right;
    });

    expect(overflow).toBeLessThanOrEqual(0);
  }
});
