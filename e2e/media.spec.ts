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

test('Media turned off in the settings leaves the website, and comes back with its files', async ({
  page,
  errors,
  content,
}) => {
  const { website } = await newWebsite(content, 'Media off');
  const cms = `/content/cms/${website.id}`;
  const post = await content.posts.create({ websiteId: website.id, title: 'Lakes' });

  const mediaLink = page
    .getByRole('complementary')
    .getByRole('link', { name: 'Media', exact: true });

  const fromLibrary = page.getByRole('button', { name: 'Choose from library' });
  const mediaOn = page.getByRole('switch', { name: 'Media on', exact: true });

  const inSlashMenu = page.getByRole('button', { name: 'Media library', exact: true });

  const openSlashMenu = async () => {
    await page.goto(`${cms}/posts/detail/${post.id}`);
    await page.locator('[contenteditable="true"]').first().click();
    await page.keyboard.type('/');
  };

  const openPostMedia = async () => {
    await page.goto(`${cms}/posts/detail/${post.id}`);
    await page.getByRole('tab', { name: 'Media', exact: true }).click();
  };

  await page.goto(`${cms}/media`);
  await page
    .locator('input[type=file][aria-label="Upload files"]')
    .setInputFiles([fileOf('lake.svg', 'image/svg+xml')]);
  await expect(page.getByRole('button', { name: /^lake\.svg/u })).toBeVisible();
  await expect(mediaLink).toBeVisible();
  await openPostMedia();
  await expect(fromLibrary.first()).toBeVisible();
  await openSlashMenu();
  await expect(inSlashMenu).toBeVisible();

  await page.goto(`${cms}/settings/media`);
  await expect(mediaOn).toBeChecked();
  await mediaOn.click();
  await expect
    .poll(async () => (await content.websites.get({ id: website.id })).mediaEnabled)
    .toBe(false);
  await expect(mediaOn).not.toBeChecked();
  await expectAccessible(page);

  // The post's own upload stays; only the library goes.
  await openPostMedia();
  await expect(page.locator('input[type=file]').first()).toBeAttached();
  await expect(fromLibrary).toHaveCount(0);
  await openSlashMenu();
  await expect(page.getByRole('button', { name: 'Quote', exact: true })).toBeVisible();
  await expect(inSlashMenu).toHaveCount(0);
  await expect(mediaLink).toHaveCount(0);

  // An old link says so, and leads to the switch.
  await page.goto(`${cms}/media`);
  await expect(page.getByText('Media is off for this website')).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('link', { name: 'Turn it on in the website settings' }).click();
  await mediaOn.click();
  await expect(mediaOn).toBeChecked();
  await expect(mediaOn).toBeEnabled();

  await page.goto(`${cms}/media`);
  await expect(page.getByRole('button', { name: /^lake\.svg/u })).toBeVisible();
  expect(errors).toEqual([]);
});
