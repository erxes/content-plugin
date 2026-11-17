import type { Client } from '@content/api';
import type { APIRequestContext } from '@playwright/test';
import { z } from 'zod';
import { expect, expectAccessible, test } from './fixtures.ts';

const PublicPosts = z.object({
  posts: z.array(z.object({ id: z.string(), title: z.string(), tagIds: z.array(z.string()) })),
});

/** The website API's published posts, as a site reads them with its key. */
const publicPosts = async (request: APIRequestContext, pluginURL: string, key: string) => {
  const response = await request.get(`${pluginURL}/public/v1/posts`, {
    headers: { 'x-api-key': key },
  });

  expect(response.status()).toBe(200);

  return PublicPosts.parse(await response.json()).posts;
};

/** A website of the spec's own, with a key the site reads it with. */
const newWebsite = async (content: Client, name: string) => {
  const website = await content.websites.create({ name: `${name} ${crypto.randomUUID()}` });
  const { key } = await content.websiteKeys.replace({ websiteId: website.id });

  return { website, key };
};

test('a post written, tagged and published in the editor shows on the website API', async ({
  page,
  errors,
  content,
  pluginURL,
}) => {
  const { website, key } = await newWebsite(content, 'Editor');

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
  await page
    .getByRole('textbox', { name: 'Content', exact: true })
    .fill('<p>Bring your ID card.</p>');

  await page.getByRole('button', { name: 'Tags', exact: true }).click();

  const suggestions = page.getByRole('listbox', { name: 'Suggestions' });

  await expect(suggestions.getByRole('option')).toHaveCount(20);
  await expect(suggestions.getByRole('option', { name: 'Weather' })).toHaveCount(0);
  await expectAccessible(page);
  await page.keyboard.type('Weath');
  await suggestions.getByRole('option', { name: 'Weather' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Tags', exact: true })).toContainText('Weather');

  await page.getByRole('combobox', { name: 'Status', exact: true }).click();
  await page.getByRole('option', { name: 'Published' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();

  await expect(page).toHaveURL(new RegExp(`/content/cms/${website.id}/posts/detail/`));
  await expect(page.getByRole('textbox', { name: 'Title', exact: true })).toHaveValue(
    'Polls open at seven',
  );
  await expectAccessible(page);

  await expect(publicPosts(page.request, pluginURL, key)).resolves.toEqual([
    expect.objectContaining({ title: 'Polls open at seven', tagIds: [tag.id] }),
  ]);
  expect(errors).toEqual([]);
});

test("a scheduled post stays off the website until core's job publishes it", async ({
  page,
  errors,
  content,
  pluginURL,
}) => {
  const { website, key } = await newWebsite(content, 'Schedule');

  await content.posts.create({
    websiteId: website.id,
    title: 'Results tonight',
    status: 'scheduled',
    scheduledAt: new Date(Date.now() + 5000),
  });

  await expect(publicPosts(page.request, pluginURL, key)).resolves.toEqual([]);
  await expect
    .poll(async () => (await publicPosts(page.request, pluginURL, key)).map((post) => post.title), {
      timeout: 60_000,
      intervals: [1000],
    })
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
