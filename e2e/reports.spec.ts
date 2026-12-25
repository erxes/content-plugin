import { expect, expectAccessible, newWebsite, test } from './fixtures.ts';

test('a report card keeps dates of its own, and its chart opens the posts behind a bar', async ({
  page,
  errors,
  content,
}) => {
  const { website } = await newWebsite(content, 'Reports', { kind: 'news' });
  const reports = `/content/cms/${website.id}/reports`;
  const politics = await content.categories.create({ websiteId: website.id, name: 'Politics' });

  await content.posts.create({
    websiteId: website.id,
    title: 'Budget passed',
    status: 'published',
    categoryIds: [politics.id],
  });
  await content.posts.create({ websiteId: website.id, title: 'Still writing', status: 'draft' });

  await page.goto(reports);

  const activity = page.locator('section').filter({
    has: page.getByRole('heading', { name: 'Post activity', exact: true }),
  });

  const dates = activity.getByRole('combobox', { name: 'Dates of Post activity' });

  // It follows the page's 30 days until it gets its own, which stay in the address.
  await expect(dates).toContainText('Last 30 days');
  await dates.click();
  await page.getByRole('option', { name: 'Last 7 days', exact: true }).click();
  await expect(page).toHaveURL(/[?&]activity=7d/);
  await expect(activity.getByRole('button', { name: /written, .* published$/ })).toHaveCount(7);
  await expect(page.getByRole('combobox', { name: 'Dates of Views' })).toContainText(
    'Last 30 days',
  );
  await page.reload();
  await expect(dates).toContainText('Last 7 days');

  // A click in the last bar's days opens what it counts: today's posts.
  const chart = activity.locator('.recharts-wrapper');
  const box = await chart.boundingBox();

  await chart.click({ position: { x: (box?.width ?? 0) - 30, y: 60 } });
  await expect(activity.getByRole('link', { name: 'Budget passed' })).toBeVisible();
  await expect(activity.getByRole('link', { name: 'Still writing' })).toHaveCount(0);
  await activity.getByRole('button', { name: 'Written 2' }).click();
  await expect(activity.getByRole('link', { name: 'Still writing' })).toBeVisible();
  await expectAccessible(page);
  await activity.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(activity.getByRole('link', { name: 'Budget passed' })).toHaveCount(0);

  // The keyboard opens a bar as well.
  await activity.getByRole('button', { name: '2 written, 1 published' }).focus();
  await page.keyboard.press('Enter');
  await expect(activity.getByRole('link', { name: 'Budget passed' })).toBeVisible();

  await page.goto(`${reports}/posts`);
  await page.getByRole('button', { name: /: 1 posts$/ }).click();
  await expect(page.getByRole('link', { name: 'Budget passed' })).toBeVisible();
  await expectAccessible(page);

  // A category opens its own report, on its card's days: its writers, and its posts.
  await page.goto(`${reports}/posts?categories=7d`);
  await page.getByRole('link', { name: 'Politics', exact: true }).click();
  await expect(page).toHaveURL(/reports\/posts\/categories\/[^/?]+\?period=7d$/);
  await expect(page.getByRole('columnheader', { name: 'Edited' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Olivia Owner' }).first()).toBeVisible();

  const posts = page.getByRole('region', { name: 'Politics' });

  await expect(posts.getByRole('link', { name: 'Budget passed', exact: true })).toBeVisible();
  await expectAccessible(page);

  // From a writer's report, it is their posts in the category.
  await page.getByRole('link', { name: 'Olivia Owner' }).first().click();
  // In the card, which only their report has: the page being left names the category in its crumbs.
  await page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: 'Categories', exact: true }) })
    .getByRole('link', { name: 'Politics', exact: true })
    .click();
  await expect(page).toHaveURL(/reports\/writers\/[^/]+\/categories\//);
  await expect(posts.getByRole('link', { name: 'Budget passed', exact: true })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Edited' })).toHaveCount(0);
  await expectAccessible(page);
  expect(errors).toEqual([]);
});

test("a company website's category opens its posts, without the writers", async ({
  page,
  errors,
  content,
}) => {
  const { website } = await newWebsite(content, 'Company reports', { kind: 'site' });
  const products = await content.categories.create({ websiteId: website.id, name: 'Products' });

  await content.posts.create({
    websiteId: website.id,
    title: 'New product',
    status: 'published',
    categoryIds: [products.id],
  });

  await page.goto(`/content/cms/${website.id}/reports`);
  await page.getByRole('link', { name: 'Products', exact: true }).click();

  const posts = page.getByRole('region', { name: 'Products' });

  await expect(posts.getByRole('link', { name: 'New product', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Writers' })).toHaveCount(0);
  await expectAccessible(page);
  expect(errors).toEqual([]);
});

test('picked days fit their field in Mongolian, on a phone too', async ({ page, content }) => {
  const { website } = await newWebsite(content, 'Огноо', { kind: 'news' });

  await page.addInitScript(() => {
    localStorage.setItem('erxes:ui:language', JSON.stringify('mn'));
  });

  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(
      `/content/cms/${website.id}/reports?period=custom&from=2026-11-26&to=2026-12-25&views=custom&views-from=2026-11-26&views-to=2026-12-25`,
    );

    // The page's dates, and the Views card's own.
    const fields = page.getByRole('button', { name: /11-р сарын 26.*12-р сарын 25/u });

    await expect(fields).toHaveCount(2);

    for (const field of await fields.all()) {
      const spill = await field.evaluate((element) => {
        const text = document.createRange();

        text.selectNodeContents(element);

        const [words, box] = [text.getBoundingClientRect(), element.getBoundingClientRect()];

        return Math.max(
          words.right - box.right,
          words.bottom - box.bottom,
          box.right - document.documentElement.clientWidth,
        );
      });

      expect(spill).toBeLessThanOrEqual(0);
    }
  }
});
