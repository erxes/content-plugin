import type { Page } from '@playwright/test';
import type { Client } from '@content/api';
import { expect, expectAccessible, newWebsite, test } from './fixtures.ts';
import { WEBSITE } from './owner.ts';

/** The owner's website, which the setup project made. */
const websiteOf = async (content: Client) => {
  const website = (await content.websites.list()).find((item) => item.name === WEBSITE.name);

  if (!website) throw new Error(`no website named ${WEBSITE.name}`);

  return website;
};

/** The website's pages the sidebar links to, for the owner, who may open every one. */
const sidebarPaths = async (page: Page, websiteId: string) => {
  // The sidebar only: the header's buttons link to pages such as posts/add.
  const links = page
    .getByRole('complementary')
    .first()
    .locator(`a[href^="/content/cms/${websiteId}/"]`);

  await links.first().waitFor({ state: 'visible' });

  const hrefs = await links.evaluateAll((anchors) =>
    anchors.map((anchor) => anchor.getAttribute('href') ?? ''),
  );

  return [...new Set(hrefs.map((href) => href.split('/').at(-1) ?? ''))];
};

/** Clicks the sidebar link, then checks the page names itself, passes axe and threw nothing. */
const opensThroughSidebar = async (page: Page, href: string, errors: string[]) => {
  const link = page.locator(`a[href="${href}"]`).first();
  const label = (await link.innerText()).trim();

  expect(label).not.toBe('');
  await link.click();
  await expect(page).toHaveURL(href);
  await expect(page.locator('header').nth(1)).toContainText(new RegExp(label, 'i'));
  await expectAccessible(page);
  expect(errors).toEqual([]);
};

const WEBSITE_PAGES = [
  'overview',
  'posts',
  'pages',
  'categories',
  'tags',
  'menus',
  'custom-types',
  'custom-fields',
];

/** The website's settings, each a page of the settings sidebar, under `settings/`, in its order. */
const SETTINGS_PAGES = [
  'details',
  'appearance',
  'languages',
  'posts',
  'search',
  'permissions',
  'api',
];

test('the sidebar lists every website page the specs open', async ({ page, errors, content }) => {
  const website = await websiteOf(content);

  await page.goto(`/content/cms/${website.id}/posts`);

  // The content pages, and the website's settings at the sidebar's foot.
  expect((await sidebarPaths(page, website.id)).toSorted()).toEqual(
    [...WEBSITE_PAGES, 'settings'].toSorted(),
  );
  expect(errors).toEqual([]);
});

test("the sidebar's foot opens the website's settings, in their own sidebar", async ({
  page,
  errors,
  content,
}) => {
  const website = await websiteOf(content);

  await page.goto(`/content/cms/${website.id}/posts`);
  await page.getByRole('link', { name: 'Website settings', exact: true }).click();
  await expect(page).toHaveURL(`/content/cms/${website.id}/settings`);
  await expect(page.getByRole('link', { name: 'Back to the website' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('All settings lists every settings page by group, and opens each', async ({
  page,
  errors,
  content,
}) => {
  const website = await websiteOf(content);
  const settings = `/content/cms/${website.id}/settings`;

  await page.goto(`${settings}/api`);
  await page.getByRole('link', { name: 'All settings' }).click();
  await expect(page).toHaveURL(settings);

  const main = page.getByRole('main');

  for (const group of ['General', 'Content', 'Access and connections']) {
    await expect(main.getByRole('region', { name: group })).toBeVisible();
  }

  // The summary's own links, group by group: the settings sidebar is in `main` too.
  const hrefs = (
    await Promise.all(
      ['General', 'Content', 'Access and connections'].map((group) =>
        main
          .getByRole('region', { name: group })
          .locator(`a[href^="${settings}/"]`)
          .evaluateAll((anchors) => anchors.map((anchor) => anchor.getAttribute('href'))),
      ),
    )
  ).flat();

  expect(hrefs).toEqual(SETTINGS_PAGES.map((name) => `${settings}/${name}`));
  await expectAccessible(page);

  await main
    .getByRole('region', { name: 'Access and connections' })
    .getByRole('link', { name: /Website API/u })
    .click();
  await expect(page).toHaveURL(`${settings}/api`);

  // A retired page, such as Customer sign-in, opens the summary.
  await page.goto(`${settings}/sign-in`);
  await expect(page).toHaveURL(settings);
  expect(errors).toEqual([]);
});

test('the websites list opens, names itself and passes axe', async ({ page, errors }) => {
  await page.goto('/content/cms');
  await expect(page.getByRole('link', { name: WEBSITE.name }).first()).toBeVisible();
  await expect(page.locator('header').nth(1)).toContainText(/websites/i);
  await expectAccessible(page);
  expect(errors).toEqual([]);
});

for (const [index, name] of WEBSITE_PAGES.entries()) {
  test(`the website's ${name} opens through the sidebar, names itself and passes axe`, async ({
    page,
    errors,
    content,
  }) => {
    const website = await websiteOf(content);
    const other = WEBSITE_PAGES[(index + 1) % WEBSITE_PAGES.length] ?? name;

    // Starts on another page, so the click is what opens this one.
    await page.goto(`/content/cms/${website.id}/${other}`);
    await opensThroughSidebar(page, `/content/cms/${website.id}/${name}`, errors);
  });
}

for (const [index, name] of SETTINGS_PAGES.entries()) {
  test(`the website's ${name} settings open through the settings sidebar and pass axe`, async ({
    page,
    errors,
    content,
  }) => {
    const website = await websiteOf(content);
    const other = SETTINGS_PAGES[(index + 1) % SETTINGS_PAGES.length] ?? name;

    await page.goto(`/content/cms/${website.id}/settings/${other}`);
    await opensThroughSidebar(page, `/content/cms/${website.id}/settings/${name}`, errors);
  });
}

test('the switcher opens the same page of another website, and /content returns to it', async ({
  page,
  errors,
  content,
}) => {
  const website = await websiteOf(content);
  const { website: other } = await newWebsite(content, 'Switch');

  await page.goto(`/content/cms/${website.id}/settings/permissions`);
  await page.getByRole('button', { name: /Switch website/u }).click();
  await page.getByRole('menuitem', { name: other.name }).click();
  await expect(page).toHaveURL(`/content/cms/${other.id}/settings/permissions`);
  await expectAccessible(page);

  // A link that names no website opens the one used last.
  await page.goto('/content');
  await expect(page).toHaveURL(`/content/cms/${other.id}/posts`);
  expect(errors).toEqual([]);
});

test('an address naming no website says so, with the way to the others', async ({
  page,
  errors,
}) => {
  await page.goto('/content/cms/no-such-website/posts');
  await expect(page.getByText('This website does not exist')).toBeVisible();
  await expect(page.getByRole('link', { name: 'See all websites' })).toBeVisible();
  await expectAccessible(page);
  expect(errors).toEqual([]);
});
