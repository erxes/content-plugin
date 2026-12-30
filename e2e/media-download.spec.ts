import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { coreClient, expect, expectAccessible, newWebsite, test } from './fixtures.ts';

const PASSWORD = `Mm-${crypto.randomUUID()}-1`;

/** What the browser saves after `start`: its name, and its bytes as text (a ZIP stores files as they are). */
const saved = async (page: Page, start: () => Promise<void>) => {
  const [download] = await Promise.all([page.waitForEvent('download'), start()]);

  return {
    name: download.suggestedFilename(),
    text: await readFile(await download.path(), 'utf8'),
  };
};

const upload = async (page: Page, name: string) => {
  await page.locator('input[type=file][aria-label="Upload files"]').setInputFiles({
    name,
    mimeType: 'text/plain',
    buffer: Buffer.from(`the text of ${name}`),
  });
  await expect(page.getByRole('button', { name: new RegExp(`^${name}`, 'u') })).toBeVisible();
};

test('selected files, a folder or the whole library download as a ZIP, with the right to', async ({
  page,
  browser,
  baseURL,
  api,
  content,
}) => {
  const { website } = await newWebsite(content, 'Downloads');
  const websiteId = website.id;
  const media = `/content/cms/${websiteId}/media`;
  const sport = await content.fileFolders.create({ websiteId, name: 'Спорт' });

  const naadam = await content.fileFolders.create({
    websiteId,
    name: 'Наадам',
    parentId: sport.id,
  });

  await page.goto(`${media}/${naadam.id}`);
  await upload(page, 'horse.txt');
  await page.goto(media);
  await upload(page, 'plan.txt');

  // Two of them ticked, one in no folder.
  await page.getByRole('checkbox', { name: 'Select horse.txt' }).click();
  await page.getByRole('checkbox', { name: 'Select plan.txt' }).click();
  await expectAccessible(page);

  const chosen = await saved(page, () =>
    page.getByRole('button', { name: 'Download', exact: true }).click(),
  );

  expect(chosen.name).toMatch(/^Downloads .*\.zip$/u);
  expect(chosen.text).toContain('Спорт/Наадам/horse.txt');
  expect(chosen.text).toContain('the text of plan.txt');
  await expect(page.getByText('Downloading 2 files as a ZIP')).toBeVisible();

  // The library's menu gives all of it; a folder's, what is in it and in the folders inside.
  const more = page.getByRole('button', { name: 'More', exact: true }).first();

  await more.click();

  const all = await saved(page, () =>
    page.getByRole('menuitem', { name: 'Download all files', exact: true }).click(),
  );

  expect(all.text).toContain('the text of horse.txt');
  expect(all.text).toContain('the text of plan.txt');

  await page.goto(`${media}/${sport.id}`);
  await more.click();

  const folder = await saved(page, () =>
    page.getByRole('menuitem', { name: 'Download this folder and folders inside' }).click(),
  );

  expect(folder.name).toBe('Спорт.zip');
  expect(folder.text).toContain('the text of horse.txt');
  expect(folder.text).not.toContain('plan.txt');

  await page.goto(`/content/cms/${websiteId}/activity`);
  await expect(page.getByText('Downloaded as a ZIP')).toHaveCount(3);

  // Named without Latin letters: `mongolian.spec.ts` reads the Members page for leftover English.
  const digits = String(crypto.getRandomValues(new Uint32Array(1))[0]);
  const email = `${digits}@e2e.test`;

  const { id: userId } = await api.users.invite({
    email,
    password: PASSWORD,
    fullName: `Сараа ${digits}`,
    role: 'member',
  });

  // Manages the library, but may not download it.
  const role = await content.roles.create({
    name: digits,
    permissions: ['content.post.view', 'content.file.manage'],
  });

  await content.team.set({ userId, roleId: role.id });

  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const core = coreClient(context.request, baseURL);

  await core.auth.signIn({ email, password: PASSWORD });
  await core.auth.onboarded({ language: 'en' });

  const theirs = await context.newPage();

  await theirs.goto(`${media}/${naadam.id}`);
  await theirs.getByRole('checkbox', { name: 'Select horse.txt' }).click();
  await expect(theirs.getByRole('button', { name: 'Delete', exact: true })).toBeVisible();
  await expect(theirs.getByRole('button', { name: 'Download', exact: true })).toBeHidden();
  await theirs.getByRole('button', { name: 'More', exact: true }).first().click();
  await expect(theirs.getByRole('menuitem', { name: 'Folder settings' })).toBeVisible();
  await expect(theirs.getByRole('menuitem', { name: /^Download/u })).toBeHidden();
  await context.close();
});
