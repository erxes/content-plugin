import type { APIRequestContext } from '@playwright/test';
import { z } from 'zod';
import { expect, expectAccessible, newWebsite, portalTokenOf, test } from './fixtures.ts';

const PublicPosts = z.object({
  posts: z.array(z.object({ id: z.string(), title: z.string(), tagIds: z.array(z.string()) })),
});

/** The website API's published posts, as a site's server reads them with its portal's token. */
const publicPosts = async (request: APIRequestContext, pluginURL: string, token: string) => {
  const response = await request.get(`${pluginURL}/portal/v1/posts`, {
    headers: { 'x-portal-token': token },
  });

  expect(response.status()).toBe(200);

  return PublicPosts.parse(await response.json()).posts;
};

test('a post written, tagged and published in the editor shows on the website API', async ({
  page,
  errors,
  api,
  content,
  pluginURL,
}) => {
  const { website } = await newWebsite(content, 'Editor');
  const token = await portalTokenOf(api, content, website.id);

  // More tags than the picker shows at once: the one wanted sorts last, so only a search finds it.
  await Promise.all(
    Array.from({ length: 25 }, (_, n) =>
      content.tags.create({ websiteId: website.id, name: `Topic ${String(n).padStart(2, '0')}` }),
    ),
  );

  const tag = await content.tags.create({ websiteId: website.id, name: 'Weather' });

  await page.goto(`/content/cms/${website.id}/posts/add`);
  await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Polls open at seven');
  await page.getByRole('textbox', { name: 'Excerpt' }).fill('Every station opens at 7:00.');
  await page.getByRole('textbox', { name: 'Content', exact: true }).fill('Bring your ID card.');

  await page.getByRole('button', { name: 'Tags', exact: true }).click();

  const suggestions = page.getByRole('listbox', { name: 'Suggestions' });

  await expect(suggestions.getByRole('option')).toHaveCount(20);
  await expect(suggestions.getByRole('option', { name: 'Weather' })).toHaveCount(0);
  await expectAccessible(page);
  await page.keyboard.type('Weath');
  await suggestions.getByRole('option', { name: 'Weather' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Tags', exact: true })).toContainText('Weather');

  await page
    .getByRole('group', { name: 'Status', exact: true })
    .getByRole('button', { name: 'Published' })
    .click();
  await page.getByRole('button', { name: 'Publish', exact: true }).click();

  // Saving goes back to the posts, where the new one is listed.
  await expect(page).toHaveURL(new RegExp(`/content/cms/${website.id}/posts$`));
  await expect(page.getByRole('row').filter({ hasText: 'Polls open at seven' })).toHaveCount(1);
  await expectAccessible(page);

  await expect(publicPosts(page.request, pluginURL, token)).resolves.toEqual([
    expect.objectContaining({ title: 'Polls open at seven', tagIds: [tag.id] }),
  ]);
  expect(errors).toEqual([]);
});

/** A one-pixel PNG, as a file the browser picks. */
const pixel = (name: string) => ({
  name,
  mimeType: 'image/png',
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  ),
});

const PublicFile = z.object({ name: z.string(), publicUrl: z.string() });

const PublicMedia = z.object({
  posts: z.array(z.object({ thumbnail: PublicFile })),
});

test('a thumbnail uploaded in the editor shows on the website at its public address', async ({
  page,
  errors,
  api,
  content,
  pluginURL,
}) => {
  const { website } = await newWebsite(content, 'Uploads');
  const token = await portalTokenOf(api, content, website.id);

  await page.goto(`/content/cms/${website.id}/posts/add`);
  await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Harvest photos');

  // The thumbnail is in the settings' Media tab, the status in the header.
  await page.getByRole('tab', { name: 'Media', exact: true }).click();

  const thumbnail = page.getByRole('group', { name: 'Thumbnail', exact: true });

  await thumbnail.locator('input[type="file"]').setInputFiles(pixel('field.png'));
  await expect(thumbnail.getByRole('img', { name: 'field.png' })).toBeVisible();
  await expectAccessible(page);

  await page
    .getByRole('group', { name: 'Status', exact: true })
    .getByRole('button', { name: 'Published' })
    .click();
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/content/cms/${website.id}/posts$`));

  const response = await page.request.get(`${pluginURL}/portal/v1/posts`, {
    headers: { 'x-portal-token': token },
  });

  const [post] = PublicMedia.parse(await response.json()).posts;

  expect(post?.thumbnail.name).toBe('field.png');

  const photo = await page.request.get(post?.thumbnail.publicUrl ?? '');

  expect(photo.status()).toBe(200);
  expect(errors).toEqual([]);
});

const PublicCustom = z.object({
  posts: z.array(
    z.object({
      id: z.string(),
      customFieldsMap: z.record(z.string(), z.record(z.string(), z.unknown())),
    }),
  ),
});

test('custom fields filled in the editor reach the website by their codes', async ({
  page,
  errors,
  api,
  content,
  pluginURL,
}) => {
  const { website } = await newWebsite(content, 'Custom');
  const token = await portalTokenOf(api, content, website.id);

  await content.fieldGroups.create({
    websiteId: website.id,
    label: 'Event',
    code: 'event',
    rules: [[{ param: 'postType', operator: 'is', value: 'post' }]],
    fields: [
      { label: 'Venue', code: 'venue', type: 'text', isRequired: true },
      { label: 'Seats', code: 'seats', type: 'number' },
      { label: 'Starts at', code: 'starts_at', type: 'datetime' },
      { label: 'Runs', code: 'runs', type: 'daterange' },
      { label: 'Box office', code: 'box_office', type: 'phone' },
    ],
  });

  await page.goto(`/content/cms/${website.id}/posts/add`);
  await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Open day');
  await page
    .getByRole('group', { name: 'Status', exact: true })
    .getByRole('button', { name: 'Published' })
    .click();

  // A required field left empty keeps the post unsaved, with why under it.
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page.getByText('Fill this in.')).toBeVisible();
  await expectAccessible(page);

  await page.getByRole('textbox', { name: 'Venue' }).fill('Main hall');
  await page.getByRole('textbox', { name: 'Seats', exact: true }).fill('120');
  // The day is typed or picked; its time starts at 09:00 and is set beside it.
  await page.getByRole('textbox', { name: 'Starts at', exact: true }).fill('2026-12-31');
  await page.getByRole('textbox', { name: 'Starts at', exact: true }).press('Tab');
  await page.getByLabel('Starts at time', { exact: true }).fill('14:30');

  // A range is two clicks on the calendar, which opens on this month: the 10th to the 12th.
  const days = await page.evaluate(() => {
    const now = new Date();
    const day = (date: number) => new Date(now.getFullYear(), now.getMonth(), date);

    const name = (date: number) =>
      day(date).toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });

    const iso = (date: number) =>
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(date).padStart(2, '0')}`;

    return { first: name(10), last: name(12), from: iso(10), to: iso(12) };
  });

  await page.getByRole('button', { name: 'Runs', exact: true }).click();
  await page.getByRole('button', { name: days.first }).click();
  await page.getByRole('button', { name: days.last }).click();
  await page.keyboard.press('Escape');
  // The phone input takes typing once its library is in.
  await expect(page.getByRole('textbox', { name: 'Box office' })).toBeEditable();
  await page.getByRole('textbox', { name: 'Box office' }).fill('+976 9911 2233');
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/content/cms/${website.id}/posts$`));

  const response = await page.request.get(`${pluginURL}/portal/v1/posts`, {
    headers: { 'x-portal-token': token },
  });

  // The website gets the moment as an ISO timestamp, from the time in the member's time zone.
  const startsAt = await page.evaluate(() => new Date('2026-12-31T14:30').toISOString());
  const [post] = PublicCustom.parse(await response.json()).posts;

  expect(post?.customFieldsMap).toEqual({
    event: {
      venue: 'Main hall',
      seats: 120,
      starts_at: startsAt,
      runs: { from: days.from, to: days.to },
      box_office: '+97699112233',
    },
  });

  await page.goto(`/content/cms/${website.id}/posts/detail/${post?.id ?? ''}`);
  await expect(page.getByRole('textbox', { name: 'Starts at', exact: true })).toHaveValue(
    'Dec 31, 2026',
  );
  await expect(page.getByLabel('Starts at time', { exact: true })).toHaveValue('14:30');
  expect(errors).toEqual([]);
});

test('a post type has its own list in the sidebar, where new posts start as that type', async ({
  page,
  errors,
  content,
}) => {
  const { website } = await newWebsite(content, 'Types');

  await content.postTypes.create({
    websiteId: website.id,
    code: 'event',
    label: 'Event',
    pluralLabel: 'Events',
  });

  await page.goto(`/content/cms/${website.id}/posts`);
  await page.getByRole('link', { name: 'Events', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/content/cms/${website.id}/types/event$`));

  await page.getByRole('link', { name: 'New Event' }).first().click();
  await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Open day');
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();

  // Saved, it is back in the type's own list, which shows only that type.
  await expect(page).toHaveURL(new RegExp(`/content/cms/${website.id}/types/event$`));
  await expect(page.getByRole('row').filter({ hasText: 'Open day' })).toHaveCount(1);
  await expectAccessible(page);
  expect(errors).toEqual([]);
});

test("a scheduled post stays off the website until core's job publishes it", async ({
  page,
  errors,
  api,
  content,
  pluginURL,
}) => {
  const { website } = await newWebsite(content, 'Schedule');
  const token = await portalTokenOf(api, content, website.id);

  await content.posts.create({
    websiteId: website.id,
    title: 'Results tonight',
    status: 'scheduled',
    scheduledAt: new Date(Date.now() + 5000),
  });

  await expect(publicPosts(page.request, pluginURL, token)).resolves.toEqual([]);
  await expect
    .poll(
      async () => (await publicPosts(page.request, pluginURL, token)).map((post) => post.title),
      {
        timeout: 60_000,
        intervals: [1000],
      },
    )
    .toEqual(['Results tonight']);

  await page.goto(`/content/cms/${website.id}/posts`);
  await expect(page.getByRole('row', { name: /Results tonight/u })).toContainText(/published/iu);
  await expectAccessible(page);
  expect(errors).toEqual([]);
});

test('a post with more tags than one list answers names every one in the editor', async ({
  page,
  errors,
  content,
}) => {
  const { website } = await newWebsite(content, 'Tagged');

  const tags = await Promise.all(
    Array.from({ length: 120 }, (_, n) =>
      content.tags.create({ websiteId: website.id, name: `Tag ${String(n).padStart(3, '0')}` }),
    ),
  );

  const post = await content.posts.create({
    websiteId: website.id,
    title: 'Everything at once',
    tagIds: tags.map((tag) => tag.id),
  });

  await page.goto(`/content/cms/${website.id}/posts/detail/${post.id}`);
  await expect(page.getByRole('button', { name: 'Tags', exact: true })).toContainText('Tag 119');
  expect(errors).toEqual([]);
});
