import { coreClient, expect, expectAccessible, newWebsite, test } from './fixtures.ts';

const PASSWORD = `Mm-${crypto.randomUUID()}-1`;

test('a member limited to a post type in settings works only on its posts', async ({
  page,
  browser,
  baseURL,
  api,
  content,
}) => {
  const { website } = await newWebsite(content, 'Limited');
  const websiteId = website.id;
  // Named without Latin letters: every spec's member shows on Members, which `mongolian.spec.ts`
  // reads for leftover English.
  const digits = String(crypto.getRandomValues(new Uint32Array(1))[0]);
  const fullName = `Сараа ${digits}`;
  const email = `${digits}@e2e.test`;

  const { id: userId } = await api.users.invite({
    email,
    password: PASSWORD,
    fullName,
    role: 'member',
  });

  const { roles } = await content.roles.list({});

  await content.team.set({
    userId,
    roleId: roles.find((role) => role.key === 'editor')?.id ?? null,
  });
  await content.postTypes.create({
    websiteId,
    code: 'video',
    label: 'Video',
    pluralLabel: 'Videos',
  });
  await content.postTypes.create({
    websiteId,
    code: 'event',
    label: 'Event',
    pluralLabel: 'Events',
  });
  await content.posts.create({ websiteId, title: 'Launch video', type: 'video' });
  await content.posts.create({ websiteId, title: 'Open day', type: 'event' });

  const plain = await content.posts.create({ websiteId, title: 'Morning news' });

  // The owner limits the member in Settings › Members.
  await page.goto(`/content/cms/${websiteId}/settings/members`);

  const card = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: 'Post types by member' }) });

  // Among many members the picker is a searchable one, which a button opens.
  await card
    .getByRole('combobox', { name: 'Member', exact: true })
    .or(card.getByRole('button', { name: /^Member/u }))
    .click();
  await page.getByRole('option', { name: fullName }).click();
  await card.getByRole('combobox', { name: 'Post types', exact: true }).click();
  await page.getByRole('option', { name: 'Video', exact: true }).click();
  // The open list hides the rest of the page from screen readers.
  await page.keyboard.press('Escape');
  await card.getByRole('button', { name: 'Limit', exact: true }).click();
  await expect(card.getByRole('listitem').filter({ hasText: fullName })).toContainText('Video');
  await expectAccessible(page);

  // The member signs in and finds only videos.
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const core = coreClient(context.request, baseURL);

  await core.auth.signIn({ email, password: PASSWORD });
  await core.auth.onboarded({ language: 'en' });

  const theirs = await context.newPage();

  await theirs.goto(`/content/cms/${websiteId}/posts`);
  await expect(theirs.getByText('Launch video')).toBeVisible();
  await expect(theirs.getByText('Open day')).toBeHidden();
  await expect(theirs.getByText('Morning news')).toBeHidden();
  await expect(theirs.getByRole('link', { name: 'Videos', exact: true })).toBeVisible();
  await expect(theirs.getByRole('link', { name: 'Events', exact: true })).toBeHidden();
  await expectAccessible(theirs);

  // A new post of theirs is a video without picking it.
  await theirs.locator('a', { hasText: 'New post' }).first().click();
  await theirs.getByRole('textbox', { name: 'Title', exact: true }).fill('Behind the scenes');
  await theirs.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect(theirs).toHaveURL(`/content/cms/${websiteId}/types/video`);
  await expect(theirs.getByText('Behind the scenes')).toBeVisible();

  // Another type's post doesn't open by its address.
  await theirs.goto(`/content/cms/${websiteId}/posts/detail/${plain.id}`);
  await expect(theirs.getByRole('textbox', { name: 'Title', exact: true })).toBeHidden();
  await context.close();
});
