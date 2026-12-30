import { expect, expectAccessible, newWebsite, test } from './fixtures.ts';

test('folders sit in folders, shared with everyone or not, and give back what they hold', async ({
  page,
  content,
}) => {
  const { website } = await newWebsite(content, 'Folders');
  const websiteId = website.id;
  const media = `/content/cms/${websiteId}/media`;
  const sport = await content.fileFolders.create({ websiteId, name: 'Sport' });

  await page.goto(`${media}/${sport.id}`);
  await page.locator('input[type=file][aria-label="Upload files"]').setInputFiles({
    name: 'final.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('final'),
  });
  await expect(page.getByRole('button', { name: /^final\.txt/u })).toBeVisible();

  // A folder made from an open one goes in it.
  await page.getByRole('button', { name: 'More', exact: true }).first().click();
  await page.getByRole('menuitem', { name: 'New folder in this one' }).click();
  await page.getByRole('textbox', { name: 'Name' }).fill('Naadam');
  await page.getByRole('switch', { name: 'Shared' }).click();
  await page.getByRole('button', { name: 'Create folder' }).click();

  const folders = page.getByRole('navigation', { name: 'Folders' });

  await expect(folders.getByRole('link', { name: /^Naadam/u })).toBeVisible();
  await expect(content.fileFolders.list({ websiteId })).resolves.toMatchObject([
    { name: 'Naadam', parentId: sport.id, shared: true },
    { name: 'Sport', parentId: null, shared: false },
  ]);

  // Files move by the folder's whole path.
  await page.getByRole('checkbox', { name: 'Select final.txt' }).click();
  await page.getByRole('button', { name: 'Move to folder' }).click();
  await page.getByRole('menuitem', { name: 'Sport › Naadam' }).click();
  await expect(page.getByRole('button', { name: /^final\.txt/u })).toBeHidden();
  await folders.getByRole('link', { name: /^Naadam/u }).click();
  await expect(page.getByRole('button', { name: /^final\.txt/u })).toBeVisible();
  await expectAccessible(page);

  // The same files as a table, which says where each one is.
  await page.goto(media);
  await page.getByRole('button', { name: 'Display' }).click();
  await page.getByText('Table', { exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('cell', { name: 'Sport › Naadam' })).toBeVisible();
  await expectAccessible(page);

  await page.goto(`/content/cms/${websiteId}/activity`);
  await expect(page.getByText('Folder: Sport → Naadam')).toBeVisible();
});
