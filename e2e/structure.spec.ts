import type { Page } from '@playwright/test';
import { expect, expectAccessible, newWebsite, test } from './fixtures.ts';

/**
 * Opens a list's "New …" panel and waits for its form: the record open before it holds the same
 * fields until the panel changes.
 */
const openNew = async (page: Page, name: string, create: string) => {
  await page.getByRole('button', { name, exact: true }).first().click();
  await expect(page.getByRole('button', { name: create, exact: true })).toBeVisible();
};

/**
 * Runs a row's menu action; a delete is confirmed in core's dialog, and so is a move to the
 * Trash that asks first (`Move to trash?`).
 */
const rowAction = async (page: Page, name: string, action: string) => {
  await page.getByRole('button', { name: `Actions for ${name}`, exact: true }).click();
  await page
    .getByRole('dialog', { name: `Actions for ${name}` })
    .getByRole('option', { name: action.replace(/\?$/u, ''), exact: true })
    .click();

  if (action === 'Delete') {
    const confirm = page.getByRole('alertdialog', { name: `Delete “${name}”?` });

    await confirm.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(confirm).toBeHidden();
  }

  if (action === 'Move to trash?') {
    const confirm = page.getByRole('alertdialog', { name: `Move “${name}” to the trash?` });

    await confirm.getByRole('button', { name: 'Move to trash', exact: true }).click();
    await expect(confirm).toBeHidden();
  }
};

const rowOf = (page: Page, name: string) =>
  page.getByRole('row').filter({ has: page.getByText(name, { exact: true }) });

test('categories are made, nested, deactivated and deleted in their panel and list', async ({
  page,
  content,
}) => {
  const { website } = await newWebsite(content, 'Categories');

  await page.goto(`/content/cms/${website.id}/categories`);
  await expect(page.getByText('No categories yet')).toBeVisible();

  await openNew(page, 'New category', 'Create category');
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('World');
  // The row's label names the picker once, then the value.
  await expect(page.getByRole('button', { name: /^Parent/u })).toHaveAccessibleName(
    'Parent No parent',
  );
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Create category' }).click();
  await expect(rowOf(page, 'World')).toBeVisible();

  await openNew(page, 'New category', 'Create category');
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Asia');
  await page.getByRole('button', { name: /^Parent/u }).click();
  await page.getByRole('option', { name: 'World', exact: true }).click();
  await page.getByRole('button', { name: 'Create category' }).click();
  await expect(rowOf(page, 'Asia')).toBeVisible();
  await page.keyboard.press('Escape');

  await rowAction(page, 'Asia', 'Deactivate');
  await expect(rowOf(page, 'Asia')).toContainText('Inactive');

  // The dialog asks where its posts and the categories under it go; by default up a level.
  await rowAction(page, 'World', 'Move to trash?');
  await expect(rowOf(page, 'World')).toHaveCount(0);
  await expect(rowOf(page, 'Asia')).toBeVisible();
  await expectAccessible(page);

  await page.goto(`/content/cms/${website.id}/trash/categories`);
  await expect(rowOf(page, 'World')).toBeVisible();
  await rowAction(page, 'World', 'Restore');
  await expect(page.getByText('The trash is empty')).toBeVisible();
  await expectAccessible(page);
});

test('tags are made and deleted', async ({ page, content }) => {
  const { website } = await newWebsite(content, 'Tags');

  await page.goto(`/content/cms/${website.id}/tags`);
  await expect(page.getByText('No tags yet')).toBeVisible();
  await openNew(page, 'New tag', 'Create tag');
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Sport');
  await page.getByRole('button', { name: 'Create tag' }).click();
  await expect(rowOf(page, 'Sport')).toBeVisible();
  await page.keyboard.press('Escape');
  await expectAccessible(page);

  await rowAction(page, 'Sport', 'Move to trash?');
  await expect(page.getByText('No tags yet')).toBeVisible();
});

test("a tag's translation is saved in its panel's Translations tab", async ({ page, content }) => {
  const { website } = await newWebsite(content, 'Tag languages');

  await content.websites.update({ id: website.id, languages: ['en', 'mn'] });

  const tag = await content.tags.create({ websiteId: website.id, name: 'Sport' });

  await page.goto(`/content/cms/${website.id}/tags`);
  await rowAction(page, 'Sport', 'Open');
  await page.getByRole('tab', { name: 'Translations' }).click();
  await page.locator('#translation-mn-title').fill('Спорт');
  await expectAccessible(page);
  await page.getByRole('complementary').getByRole('button', { name: 'Save', exact: true }).click();

  await expect
    .poll(async () =>
      (await content.translations.list({ objectType: 'tag', objectId: tag.id })).map(
        (row) => row.title,
      ),
    )
    .toEqual(['Спорт']);
});

test('a row menu stays open while the list refreshes under it', async ({ page, content }) => {
  const { website } = await newWebsite(content, 'Refresh');

  await content.tags.create({ websiteId: website.id, name: 'Sport' });
  await page.goto(`/content/cms/${website.id}/tags`);
  await page.getByRole('button', { name: 'Actions for Sport', exact: true }).click();
  await expect(page.getByRole('option', { name: 'Move to trash', exact: true })).toBeVisible();

  // Someone else adds a tag; the list reads it again when the connection comes back.
  await content.tags.create({ websiteId: website.id, name: 'Weather' });
  await page.context().setOffline(true);
  await page.context().setOffline(false);
  await expect(rowOf(page, 'Weather')).toBeVisible();

  await expect(page.getByRole('option', { name: 'Move to trash', exact: true })).toBeVisible();
});

test('a menu is made, and its entries link to a page or several categories', async ({
  page,
  content,
}) => {
  const { website } = await newWebsite(content, 'Menus');

  await content.pages.create({ websiteId: website.id, name: 'About', status: 'published' });
  await content.categories.create({ websiteId: website.id, name: 'Sport' });
  await content.categories.create({ websiteId: website.id, name: 'Arts' });
  await page.goto(`/content/cms/${website.id}/menus`);

  // A new website has its Main menu; Footer is made from the sidebar and listed there.
  await openNew(page, 'New menu', 'Create menu');
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Footer');
  await page.getByRole('button', { name: 'Create menu' }).click();
  await expect(page.getByRole('textbox', { name: 'Code', exact: true })).toHaveValue('footer');
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Footer', exact: true }).click();
  // Every menu's page has New entry too, in its first menu: wait for Footer's to replace it.
  await expect(page.getByRole('navigation', { name: 'breadcrumb' })).toContainText('Footer');

  await openNew(page, 'New entry', 'Create entry');
  await expect(page.getByRole('combobox', { name: /^Menu/u })).toHaveAccessibleName('Menu Footer');
  await page.getByRole('textbox', { name: 'Label', exact: true }).fill('About us');
  await page.getByRole('combobox', { name: /^Links to/u }).click();
  await page.getByRole('option', { name: 'Page', exact: true }).click();
  await page.getByRole('button', { name: /^Target/u }).click();
  await page.getByRole('option', { name: 'About', exact: true }).click();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Create entry' }).click();
  await expect(rowOf(page, 'About us')).toContainText('Page · About');
  await page.keyboard.press('Escape');

  await openNew(page, 'New entry', 'Create entry');
  await page.getByRole('textbox', { name: 'Label', exact: true }).fill('Topics');
  await page.getByRole('combobox', { name: /^Links to/u }).click();
  await page.getByRole('option', { name: 'Category', exact: true }).click();
  await page.getByRole('button', { name: /^Target/u }).click();
  await page.getByRole('option', { name: 'Sport', exact: true }).click();
  await page.getByRole('option', { name: 'Arts', exact: true }).click();
  await page.getByRole('button', { name: /^Target/u }).click();
  await page.getByRole('button', { name: 'Create entry' }).click();
  await expect(rowOf(page, 'Topics')).toContainText('Categories · Sport, Arts');
  await page.keyboard.press('Escape');

  // Each menu lists its own entries.
  await page.getByRole('link', { name: 'Main', exact: true }).click();
  await expect(rowOf(page, 'About us')).toHaveCount(0);
  await page.getByRole('link', { name: 'Footer', exact: true }).click();

  // The Trash gives an entry back, so moving it there asks nothing.
  await rowAction(page, 'About us', 'Move to trash');
  await expect(rowOf(page, 'About us')).toHaveCount(0);
});

test('a post type is made and deleted', async ({ page, content }) => {
  const { website } = await newWebsite(content, 'Types');

  await page.goto(`/content/cms/${website.id}/settings/post-types`);
  await openNew(page, 'New post type', 'Create post type');
  await page.getByRole('textbox', { name: 'Code', exact: true }).fill('event');
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Event');
  await page.getByRole('textbox', { name: 'Plural name', exact: true }).fill('Events');
  await page.getByRole('button', { name: 'Create post type' }).click();
  // The list names a type by its plural.
  await expect(rowOf(page, 'Events')).toBeVisible();
  await page.keyboard.press('Escape');
  await expectAccessible(page);

  await rowAction(page, 'Event', 'Delete');
  await expect(rowOf(page, 'Events')).toHaveCount(0);
});

test('a field group is made and deleted', async ({ page, content }) => {
  const { website } = await newWebsite(content, 'Fields');

  await page.goto(`/content/cms/${website.id}/settings/custom-fields`);
  await openNew(page, 'New group', 'Create group');
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Extra');
  await page.getByRole('textbox', { name: 'Code', exact: true }).fill('extra');
  await page.getByRole('button', { name: 'Add field' }).click();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Create group' }).click();
  await expect(rowOf(page, 'Extra')).toBeVisible();
  await page.keyboard.press('Escape');

  await rowAction(page, 'Extra', 'Delete');
  await expect(rowOf(page, 'Extra')).toHaveCount(0);
});
