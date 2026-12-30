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

  return [...new Set(hrefs.map((href) => href.slice(`/content/cms/${websiteId}/`.length)))];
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

/**
 * Each opens from the next one's page. For review, Categories and Tags show under Posts only while
 * Posts is open, so each of them comes just before another page of Posts; the reports' pages, as
 * well, just before another report.
 */
const WEBSITE_PAGES = [
  'review',
  'categories',
  'tags',
  'posts',
  'trash/posts',
  'reports/posts',
  'reports/writers',
  'reports/health',
  'reports',
  'activity',
  'pages',
  'media',
  'menus',
];

/** The lists the sidebar shows under Posts while Posts is open. */
const UNDER_POSTS = ['review', 'categories', 'tags'];

/** The report pages the sidebar shows under Reports while a report is open. */
const UNDER_REPORTS = ['reports/posts', 'reports/writers', 'reports/health'];

/** The website's settings, each a page of the settings sidebar, under `settings/`, in its order. */
const SETTINGS_PAGES = [
  'details',
  'languages',
  'search',
  'redirects',
  'posts',
  'post-types',
  'custom-fields',
  'media',
  'banners',
  'members',
  'roles',
  'api',
];

test('the sidebar lists every website page the specs open', async ({ page, errors, content }) => {
  const website = await websiteOf(content);

  await page.goto(`/content/cms/${website.id}/posts`);

  // The content pages, and the website's settings at the sidebar's foot; the reports' pages fold
  // away out of them. Media joins once the website says its library is on.
  await expect
    .poll(async () => (await sidebarPaths(page, website.id)).toSorted())
    .toEqual(
      [...WEBSITE_PAGES.filter((path) => !UNDER_REPORTS.includes(path)), 'settings'].toSorted(),
    );

  // Out of Posts, its lists fold away under it; in a report, the reports' pages show.
  await page.goto(`/content/cms/${website.id}/reports`);
  await expect
    .poll(async () => (await sidebarPaths(page, website.id)).toSorted())
    .toEqual(
      [...WEBSITE_PAGES.filter((path) => !UNDER_POSTS.includes(path)), 'settings'].toSorted(),
    );
  expect(errors).toEqual([]);
});

test('the old addresses of post types, custom fields and the overview open where they went', async ({
  page,
  errors,
  content,
}) => {
  const website = await websiteOf(content);
  const cms = `/content/cms/${website.id}`;

  await page.goto(`${cms}/custom-types`);
  await expect(page).toHaveURL(`${cms}/settings/post-types`);
  await page.goto(`${cms}/custom-fields`);
  await expect(page).toHaveURL(`${cms}/settings/custom-fields`);
  // The overview went into the reports.
  await page.goto(`${cms}/overview`);
  await expect(page).toHaveURL(`${cms}/reports`);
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
  await expect(page).toHaveURL(`/content/cms/${website.id}/settings/details`);
  await expect(page.getByRole('link', { name: 'Back to the website' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('settings opens its first sidebar section and retired addresses return there', async ({
  page,
  errors,
  content,
}) => {
  const website = await websiteOf(content);
  const settings = `/content/cms/${website.id}/settings`;

  await page.goto(`/content/cms/${website.id}/posts`);
  await page.getByRole('link', { name: 'Website settings', exact: true }).click();
  await expect(page).toHaveURL(`${settings}/details`);
  const links = page.getByRole('complementary').first().locator(`a[href^="${settings}/"]`);
  expect(
    await links.evaluateAll((anchors) => anchors.map((anchor) => anchor.getAttribute('href'))),
  ).toEqual(SETTINGS_PAGES.map((name) => `${settings}/${name}`));
  await page.goBack();
  await expect(page).toHaveURL(`/content/cms/${website.id}/posts`);
  await page.goto(settings);
  await expect(page).toHaveURL(`${settings}/details`);
  await expect(page.getByRole('link', { name: 'All settings', exact: true })).toHaveCount(0);
  await expectAccessible(page);

  await page.getByRole('link', { name: 'Website API', exact: true }).click();
  await expect(page).toHaveURL(`${settings}/api`);

  await page.goto(`${settings}/sign-in`);
  await expect(page).toHaveURL(`${settings}/details`);

  // Appearance went into Website details, with the logo and the favicon.
  await page.goto(`${settings}/appearance`);
  await expect(page).toHaveURL(`${settings}/details`);
  await expect(page.getByText('Favicon', { exact: true })).toBeVisible();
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

  await page.goto(`/content/cms/${website.id}/settings/members`);
  await page.getByRole('button', { name: /Switch website/u }).click();
  await page.getByRole('menuitem', { name: other.name }).click();
  await expect(page).toHaveURL(`/content/cms/${other.id}/settings/members`);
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
