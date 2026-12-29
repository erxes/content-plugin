import { expect, expectAccessible, newWebsite, test } from './fixtures.ts';

test('a group with repeating rows and linked posts is made, then filled in on a post', async ({
  page,
  content,
}) => {
  const { website } = await newWebsite(content, 'Repeating rows');
  const websiteId = website.id;

  const budget = await content.posts.create({ websiteId, title: 'Budget passed' });

  await page.goto(`/content/cms/${websiteId}/settings/custom-fields`);
  await page.getByRole('button', { name: 'New group' }).first().click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Event');
  await page.getByRole('button', { name: 'Add field' }).first().click();
  await page.getByRole('textbox', { name: 'Label' }).fill('Speakers');
  await page.getByRole('button', { name: 'Field type' }).click();
  await page.getByRole('option', { name: 'Repeating rows' }).click();
  await expect(page.getByText('Fields of each row')).toBeVisible();
  await page.getByRole('button', { name: 'Add field' }).last().click();
  await page.getByRole('textbox', { name: 'Label' }).last().fill('Speaker');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Create group' }).click();

  const speakers = async () => {
    const [group] = await content.fieldGroups.list({ websiteId });

    return group?.fields[0];
  };

  await expect
    .poll(async () => (await speakers())?.fields.map((field) => field.code))
    .toEqual(['speaker']);

  const linked = await content.fieldGroups.create({
    websiteId,
    label: 'More',
    code: 'more',
    rules: [[{ param: 'postType', operator: 'is', value: 'post' }]],
    fields: [{ label: 'See also', code: 'see_also', type: 'posts' }],
  });

  const post = await content.posts.create({ websiteId, title: 'Open day' });

  await page.goto(`/content/cms/${websiteId}/posts/detail/${post.id}`);
  await page.getByRole('button', { name: 'Add row' }).click();
  await page.getByRole('textbox', { name: 'Speaker' }).fill('Saraa');
  await page.getByRole('button', { name: 'Add row' }).click();
  await page.getByRole('textbox', { name: 'Speaker' }).last().fill('Bat');
  await page.getByRole('button', { name: 'Move up' }).last().click();
  await page.getByRole('button', { name: 'See also' }).click();
  await page.getByRole('option', { name: 'Budget passed' }).click();
  await page.keyboard.press('Escape');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();

  const rows = await speakers();
  const speaker = rows?.fields[0]?.id ?? '';

  await expect
    .poll(async () => (await content.posts.get({ id: post.id })).post.customFieldsData)
    .toEqual([
      { field: rows?.id, value: [{ [speaker]: 'Bat' }, { [speaker]: 'Saraa' }] },
      { field: linked.fields[0]?.id, value: [budget.id] },
    ]);
});
