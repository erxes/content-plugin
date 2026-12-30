import type { Page } from '@playwright/test';
import { expect, expectAccessible, newWebsite, test } from './fixtures.ts';
import { OWNER } from './owner.ts';

/** Runs a row's menu action; a delete is confirmed in core's dialog. */
const rowAction = async (page: Page, name: string, action: string) => {
  await page.getByRole('button', { name: `Actions for ${name}`, exact: true }).click();
  await page
    .getByRole('dialog', { name: `Actions for ${name}` })
    .getByRole('option', { name: action, exact: true })
    .click();
};

const rowOf = (page: Page, title: string) =>
  page.getByRole('row').filter({ has: page.getByText(title, { exact: true }) });

test("a customer's Posts tab in core opens and says when there are none", async ({ page, api }) => {
  const customer = await api.customers.create({ firstName: 'Saraa', lastName: 'Reader' });

  await page.goto(`/contacts/customers/${customer.id}`);
  await page.getByRole('tab', { name: 'Posts', exact: true }).click();
  await expect(page.getByRole('tabpanel', { name: 'Posts' })).toContainText('None yet');
  await expectAccessible(page);
});

test('posts are featured, published, duplicated and moved to the trash from the list', async ({
  page,
  content,
}) => {
  const { website } = await newWebsite(content, 'Actions');

  await content.posts.create({ websiteId: website.id, title: 'Budget vote' });
  await content.posts.create({ websiteId: website.id, title: 'Road works' });
  await page.goto(`/content/cms/${website.id}/posts`);
  // A company's website has no review step: a post not yet live is a draft.
  await expect(rowOf(page, 'Budget vote')).toContainText('Draft');

  await rowAction(page, 'Budget vote', 'Publish');
  // The list shows each change without a reload.
  await expect(rowOf(page, 'Budget vote')).toContainText('Published');

  await rowAction(page, 'Budget vote', 'Feature');
  await rowAction(page, 'Budget vote', 'Unfeature');

  await rowAction(page, 'Budget vote', 'Duplicate');
  // A copy opens in the editor as a draft.
  await expect(page).toHaveURL(new RegExp(`/content/cms/${website.id}/posts/detail/`));
  await expect(page.getByRole('textbox', { name: 'Title', exact: true })).toHaveValue(
    /Budget vote/u,
  );

  await page.goto(`/content/cms/${website.id}/posts`);
  await expect(page.getByRole('row').filter({ hasText: 'Budget vote' })).toHaveCount(2);

  // The trash gives posts back, so moving them there asks nothing.
  await rowAction(page, 'Road works', 'Move to trash');
  await expect(rowOf(page, 'Road works')).toHaveCount(0);

  await page.getByRole('checkbox', { name: 'Select all rows' }).check();
  await page.getByRole('button', { name: 'Move to trash', exact: true }).click();
  await expect(page.getByText('No posts yet')).toBeVisible();
  await expectAccessible(page);
});

test('the trash restores posts and deletes them forever', async ({ page, content }) => {
  const { website } = await newWebsite(content, 'Trash');
  const kept = await content.posts.create({ websiteId: website.id, title: 'Kept' });
  const gone = await content.posts.create({ websiteId: website.id, title: 'Gone' });

  await content.posts.removeMany({ ids: [kept.id, gone.id] });
  await page.goto(`/content/cms/${website.id}/trash/posts`);
  await expect(rowOf(page, 'Kept')).toHaveCount(1);
  await expectAccessible(page);

  await rowAction(page, 'Kept', 'Restore');
  await expect(rowOf(page, 'Kept')).toHaveCount(0);

  await rowAction(page, 'Gone', 'Delete forever');
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Delete forever', exact: true })
    .click();
  await expect(page.getByText('The trash is empty')).toBeVisible();

  await page.goto(`/content/cms/${website.id}/posts`);
  await expect(rowOf(page, 'Kept')).toHaveCount(1);
});

test('a search that finds nothing says so, and Clear filters brings every post back', async ({
  page,
  content,
}) => {
  const { website } = await newWebsite(content, 'Search');

  await content.posts.create({ websiteId: website.id, title: 'Budget vote' });
  await content.posts.create({ websiteId: website.id, title: 'Road works' });

  // A search lives in the address, so a shared link opens it.
  await page.goto(`/content/cms/${website.id}/posts?searchValue=road`);
  await expect(rowOf(page, 'Road works')).toBeVisible();
  await expect(rowOf(page, 'Budget vote')).toHaveCount(0);

  // `%` is a letter to search for, not a wildcard.
  await page.goto(`/content/cms/${website.id}/posts?searchValue=%25`);
  await expect(page.getByText('No records match these filters')).toBeVisible();
  await expectAccessible(page);

  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(rowOf(page, 'Budget vote')).toBeVisible();
  await expect(rowOf(page, 'Road works')).toBeVisible();
});

test("the Author filter lists the organisation's members, not only Me", async ({
  page,
  content,
}) => {
  const { website } = await newWebsite(content, 'Authors');

  await content.posts.create({ websiteId: website.id, title: 'Budget vote' });
  await page.goto(`/content/cms/${website.id}/posts`);
  await expect(rowOf(page, 'Budget vote')).toBeVisible();

  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  await page.getByRole('option', { name: 'Author', exact: true }).click();
  await expect(
    page.getByRole('option', { name: `${OWNER.firstName} ${OWNER.lastName}` }),
  ).toBeVisible();
  await expectAccessible(page);
});

test('a website is made, its settings saved, and deleted', async ({ page, content }) => {
  const name = `Weekly ${crypto.randomUUID()}`;

  await page.goto('/content/cms');
  await page.getByRole('button', { name: 'New website', exact: true }).first().click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill(name);
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Create website' }).click();
  await expect(page.getByRole('link', { name }).first()).toBeVisible();

  const website = (await content.websites.list()).find((item) => item.name === name);

  if (!website) throw new Error(`no website named ${name}`);

  // Each settings page saves its own settings. Leaving before the server has them drops the save.
  await page.goto(`/content/cms/${website.id}/settings/details`);
  await page.getByRole('textbox', { name: 'Domain', exact: true }).fill('weekly.example.com');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect
    .poll(async () => content.websites.get({ id: website.id }))
    .toMatchObject({ domain: 'weekly.example.com' });

  await page.goto(`/content/cms/${website.id}/settings/posts`);
  await page.getByRole('combobox', { name: 'Status of new posts', exact: true }).click();
  await page.getByRole('option', { name: 'Published', exact: true }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect
    .poll(async () => content.websites.get({ id: website.id }))
    .toMatchObject({ defaultPostStatus: 'published' });

  // What was saved is what the pages show after a reload.
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Status of new posts' })).toHaveText('Published');
  await page.goto(`/content/cms/${website.id}/settings/details`);
  await expect(page.getByRole('textbox', { name: 'Domain', exact: true })).toHaveValue(
    'weekly.example.com',
  );
  await expectAccessible(page);

  await page.getByRole('button', { name: 'Delete website', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page).toHaveURL(/\/content\/cms$/u);
  await expect(page.getByRole('link', { name })).toHaveCount(0);
});

test('the SEO & sharing page saves the short title and the keywords', async ({ page, content }) => {
  const { website } = await newWebsite(content, 'Seo');

  await page.goto(`/content/cms/${website.id}/settings/search`);
  await page.getByRole('textbox', { name: 'Short title', exact: true }).fill('Seo');

  const keywords = page.getByRole('textbox', { name: 'SEO keywords', exact: true });

  await keywords.fill('news');
  await keywords.press('Enter');
  await keywords.fill('erxes');
  await keywords.press('Enter');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
  await expect
    .poll(async () => content.websites.get({ id: website.id }))
    .toMatchObject({ shortTitle: 'Seo', metaKeywords: ['news', 'erxes'] });

  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Short title', exact: true })).toHaveValue('Seo');
  await expect(page.getByText('erxes', { exact: true })).toBeVisible();
  await expectAccessible(page);
});

test('the Website API page saves its switch and what the website can do at once', async ({
  page,
  content,
  errors,
}) => {
  const { website } = await newWebsite(content, 'Wire');

  await page.goto(`/content/cms/${website.id}/settings/api`);
  await expect(page.getByRole('checkbox', { name: /Read published content/u })).toBeDisabled();

  const write = page.getByRole('checkbox', { name: /Add posts and content/u });

  await write.click();
  await expect(write).toBeChecked();
  await expect
    .poll(async () => (await content.websites.get({ id: website.id })).portalAccess)
    .toBe('write');

  const on = page.getByRole('switch', { name: 'Website API on' });

  await on.click();
  await expect(on).not.toBeChecked();
  await expect
    .poll(async () => (await content.websites.get({ id: website.id })).portalApiEnabled)
    .toBe(false);

  // The portal, and what the website's apps need to call the API.
  await expect(page.getByRole('heading', { name: 'Portal', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Address and token' })).toBeVisible();
  await expect(page.getByText(/\/portal\/v1$/u).first()).toBeVisible();
  await expectAccessible(page);
  expect(errors).toEqual([]);
});
