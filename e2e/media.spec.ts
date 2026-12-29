import { expect, expectAccessible, newWebsite, test } from './fixtures.ts';

/** A file as the browser's file window gives it; core stores what it is given. */
const fileOf = (name: string, mimeType: string) => ({ name, mimeType, buffer: Buffer.from(name) });

test('a file goes from the media library into a post, and says where it is used', async ({
  page,
  content,
}) => {
  const { website } = await newWebsite(content, 'Media');
  const media = `/content/cms/${website.id}/media`;

  await page.goto(media);
  await page
    .locator('input[type=file][aria-label="Upload files"]')
    .setInputFiles([fileOf('lake.svg', 'image/svg+xml'), fileOf('report.txt', 'text/plain')]);
  await expect(page.getByRole('button', { name: /^report\.txt/u })).toBeVisible();
  await expectAccessible(page);

  // What is written about it once comes along each time it is picked.
  await page.getByRole('button', { name: /^lake\.svg/u }).click();
  await page.getByRole('textbox', { name: 'Alt text' }).fill('A blue lake');
  await page.getByRole('textbox', { name: 'Credit' }).fill('Bat');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();

  const post = await content.posts.create({ websiteId: website.id, title: 'Lakes of the north' });

  await page.goto(`/content/cms/${website.id}/posts/detail/${post.id}`);
  await page.getByRole('tab', { name: 'Media', exact: true }).click();
  await page.getByRole('button', { name: 'Choose from library' }).first().click();

  const picker = page.getByRole('dialog', { name: 'Media library' });

  // A thumbnail takes images only.
  await expect(picker.getByText('report.txt')).toBeHidden();
  await picker.getByRole('button', { name: /^lake\.svg/u }).click();
  await expectAccessible(page);
  await picker.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();

  await expect
    .poll(async () => (await content.posts.get({ id: post.id })).post.thumbnail)
    .toMatchObject({ name: 'lake.svg', alt: 'A blue lake', credit: 'Bat' });

  await page.goto(media);
  await page.getByRole('button', { name: /^lake\.svg/u }).click();
  await expect(page.getByRole('link', { name: /^Lakes of the north/u })).toBeVisible();

  // Deleting it says first that a post would miss it.
  await page.getByRole('checkbox', { name: 'Select lake.svg' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByText('In use: 1.')).toBeVisible();
});
