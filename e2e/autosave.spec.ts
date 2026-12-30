import { expect, expectAccessible, newWebsite, test } from './fixtures.ts';

test('what was typed and never saved waits in the editor, to restore or discard', async ({
  page,
  content,
}) => {
  const { website } = await newWebsite(content, 'Autosave');
  const post = await content.posts.create({ websiteId: website.id, title: 'First title' });
  const editor = `/content/cms/${website.id}/posts/detail/${post.id}`;
  const title = page.getByRole('textbox', { name: 'Title', exact: true });
  const offer = page.getByText('that were not saved');

  await page.goto(editor);
  await title.fill('Second title');
  await expect(page.getByText('Unsaved changes kept')).toBeVisible();
  // Another member's copy is theirs; the saved post is as it was.
  expect((await content.posts.get({ id: post.id })).post.title).toBe('First title');

  page.on('dialog', (dialog) => void dialog.accept());
  await page.reload();
  await expect(title).toHaveValue('First title');
  await expect(offer).toBeVisible();
  await expectAccessible(page);

  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await expect(title).toHaveValue('Second title');
  await expect(offer).toBeHidden();

  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect
    .poll(async () => (await content.posts.get({ id: post.id })).post.title)
    .toBe('Second title');
  // The copy goes just after the save.
  await expect
    .poll(() =>
      content.autosaves.get({
        websiteId: website.id,
        objectType: 'post',
        objectId: post.id,
        language: website.language,
      }),
    )
    .toBeNull();

  // Saved, so nothing waits any more.
  await page.goto(editor);
  await expect(title).toHaveValue('Second title');
  await expect(offer).toBeHidden();
});

test('a new page keeps what was typed, and Discard drops it', async ({ page, content }) => {
  const { website } = await newWebsite(content, 'Autosave page');
  const editor = `/content/cms/${website.id}/pages/detail`;
  const name = page.getByRole('textbox', { name: 'Name', exact: true });
  const offer = page.getByText('that were not saved');

  await page.goto(editor);
  await name.fill('About us');
  await expect(page.getByText('Unsaved changes kept')).toBeVisible();

  page.on('dialog', (dialog) => void dialog.accept());
  await page.reload();
  await page.getByRole('button', { name: 'Discard changes', exact: true }).click();
  await expect(offer).toBeHidden();
  await expect(name).toHaveValue('');

  await expect
    .poll(() =>
      content.autosaves.get({
        websiteId: website.id,
        objectType: 'page',
        objectId: null,
        language: website.language,
      }),
    )
    .toBeNull();
});
