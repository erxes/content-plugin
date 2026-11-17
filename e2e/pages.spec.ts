import type { Page } from '@playwright/test';
import type { Client } from '@content/api';
import { expect, expectAccessible, test } from './fixtures.ts';
import { WEBSITE } from './owner.ts';

/** The owner's website, which the setup project made. */
const websiteOf = async (content: Client) => {
  const website = (await content.websites.list()).data.find((item) => item.name === WEBSITE.name);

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
  'posts',
  'pages',
  'categories',
  'tags',
  'menus',
  'custom-types',
  'custom-fields',
  'settings',
];

test('the sidebar lists every website page the specs open', async ({ page, errors, content }) => {
  const website = await websiteOf(content);

  await page.goto(`/content/cms/${website.id}/posts`);

  expect((await sidebarPaths(page, website.id)).toSorted()).toEqual(WEBSITE_PAGES.toSorted());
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
