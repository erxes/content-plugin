import { coreClient, expect, expectAccessible, newWebsite, test } from './fixtures.ts';

const PASSWORD = `Mm-${crypto.randomUUID()}-1`;

test('a member whose role hides custom fields edits a post without them, and they stay', async ({
  page,
  browser,
  baseURL,
  api,
  content,
}) => {
  const { website } = await newWebsite(content, 'Hidden fields');
  const websiteId = website.id;

  const group = await content.fieldGroups.create({
    websiteId,
    label: 'Event',
    code: 'event',
    rules: [[{ param: 'postType', operator: 'is', value: 'post' }]],
    fields: [
      { label: 'Venue', code: 'venue', type: 'text' },
      { label: 'Host', code: 'host', type: 'text', isRequired: true },
    ],
  });

  // The required Host is empty: it must not stop a member who can't see it.
  const customFieldsData = [{ field: group.fields[0]?.id ?? '', value: 'Main hall' }];

  const post = await content.posts.create({
    websiteId,
    title: 'Open day',
    status: 'draft',
    customFieldsData,
  });

  // Named without Latin letters: `mongolian.spec.ts` reads the Members page for leftover English.
  const digits = String(crypto.getRandomValues(new Uint32Array(1))[0]);
  const email = `${digits}@e2e.test`;

  const { id: userId } = await api.users.invite({
    email,
    password: PASSWORD,
    fullName: `Сараа ${digits}`,
    role: 'member',
  });

  // A role of the spec's own, so the ready-made ones stay as other specs expect them.
  const role = await content.roles.create({
    name: digits,
    permissions: [
      'content.post.view',
      'content.post.edit',
      'content.post.approve',
      'content.post.all_authors',
      'content.post.custom_fields',
    ],
  });

  await content.team.set({ userId, roleId: role.id });

  // The owner sees the field, on a post of its own: opening the member's would lock it for them.
  const other = await content.posts.create({ websiteId, title: 'Closing day', customFieldsData });

  await page.goto(`/content/cms/${websiteId}/posts/detail/${other.id}`);
  await expect(page.getByRole('textbox', { name: 'Venue' })).toHaveValue('Main hall');

  // They turn it off for the role in Settings › Roles.
  await page.goto(`/content/cms/${websiteId}/settings/roles`);

  const right = page.getByRole('checkbox', { name: `${digits}: See and fill in custom fields` });

  await expect(right).toBeChecked();
  await right.click();
  await expect(right).not.toBeChecked();
  await expect(right).toBeEnabled();
  await expectAccessible(page);

  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const core = coreClient(context.request, baseURL);

  await core.auth.signIn({ email, password: PASSWORD });
  await core.auth.onboarded({ language: 'en' });

  const theirs = await context.newPage();

  await theirs.goto(`/content/cms/${websiteId}/posts/detail/${post.id}`);

  const title = theirs.getByRole('textbox', { name: 'Title', exact: true });

  await expect(title).toHaveValue('Open day');
  await expect(theirs.getByRole('textbox', { name: 'Venue' })).toBeHidden();
  await expect(theirs.getByRole('textbox', { name: 'Host' })).toBeHidden();
  await expectAccessible(theirs);
  await title.fill('Open week');
  await theirs.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect(theirs).toHaveURL(`/content/cms/${websiteId}/posts`);
  await context.close();

  await expect(content.posts.get({ id: post.id })).resolves.toMatchObject({
    post: { title: 'Open week', customFieldsData },
  });
});
