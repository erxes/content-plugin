import type { Page } from '@playwright/test';
import { expect, expectAccessible, test } from './fixtures.ts';

/** The words underlined on the page, which the text itself says nothing of. */
const underlined = (page: Page) =>
  page.evaluate(() =>
    [...(CSS.highlights.get('content-spelling') ?? [])].map((marked) => {
      const range = document.createRange();

      range.setStart(marked.startContainer, marked.startOffset);
      range.setEnd(marked.endContainer, marked.endOffset);

      return range.toString();
    }),
  );

test('a misspelled Mongolian word is underlined, corrected from its menu or added to the website', async ({
  page,
  errors,
  content,
}) => {
  const website = await content.websites.create({
    name: `Spelling ${crypto.randomUUID()}`,
    language: 'mn',
    languages: ['mn'],
  });

  await page.goto(`/content/cms/${website.id}/posts/add`);

  const body = page.getByRole('textbox', { name: 'Content', exact: true });
  // The start of the first line, where the first word is.
  const firstWord = { position: { x: 12, y: 10 } };

  await body.fill('Нилээд урт түвшин.');
  await expect.poll(() => underlined(page)).toEqual(['Нилээд']);

  await body.getByText('Нилээд урт').click(firstWord);
  await expect(page.getByRole('button', { name: 'Add to dictionary' })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Нэлээд', exact: true }).click();
  await expect(body).toContainText('Нэлээд урт түвшин.');
  await expect.poll(() => underlined(page)).toEqual([]);

  await body.fill('Эрксэс урт.');
  await expect.poll(() => underlined(page)).toEqual(['Эрксэс']);
  await body.getByText('Эрксэс урт').click(firstWord);
  await page.getByRole('button', { name: 'Add to dictionary' }).click();
  await expect.poll(() => underlined(page)).toEqual([]);

  const { words } = await content.spellingWords.list({ websiteId: website.id });

  expect(words.map(({ word }) => word)).toEqual(['Эрксэс']);
  expect(errors).toEqual([]);
});
