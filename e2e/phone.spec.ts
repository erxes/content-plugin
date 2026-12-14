import { expect, expectAccessible, newWebsite, test } from './fixtures.ts';

// A member managing content from a phone's browser, at an iPhone's width.
test.use({ viewport: { width: 375, height: 812 } });

test("a list's add button stays on screen on a phone", async ({ page, content }) => {
  const { website } = await newWebsite(content, 'Phone header');

  await page.goto(`/content/cms/${website.id}/categories`);
  await expect(page.getByRole('button', { name: 'New category' }).first()).toBeInViewport({
    ratio: 1,
  });
  await page.goto(`/content/cms/${website.id}/overview`);
  await expect(page.getByRole('combobox', { name: 'Date range' })).toBeInViewport({ ratio: 1 });
  await expectAccessible(page);
});

test('selected posts are published from the bar on a phone', async ({ page, content }) => {
  const { website } = await newWebsite(content, 'Phone actions');

  await content.posts.create({ websiteId: website.id, title: 'Road works' });
  await page.goto(`/content/cms/${website.id}/posts`);
  await expect(page.getByRole('row').filter({ hasText: 'Road works' })).toBeVisible();
  await page.getByRole('checkbox', { name: 'Select all rows' }).check();

  const publish = page
    .getByRole('dialog', { name: 'Actions for the selected records' })
    .getByRole('button', { name: 'Publish', exact: true });

  // The bar fits the screen, so the page keeps the phone's width and the bar stays in sight.
  await expect(publish).toBeInViewport({ ratio: 1 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  await publish.click();
  await expect
    .poll(async () => (await content.posts.list({ websiteId: website.id })).posts[0]?.status)
    .toBe('published');
});
