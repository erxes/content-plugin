import type { Page } from '@playwright/test';
import { atRest, expect, newWebsite, test } from './fixtures.ts';
import { OWNER } from './owner.ts';

/** English words left in what a Mongolian member reads: text, labels and placeholders. */
const englishIn = (page: Page) =>
  page.evaluate(() => {
    // Codes, addresses and typed values are data, not interface text; dnd-kit's spoken help is
    // core's table's own (a core gap, in English).
    const DATA = 'code, pre, input, textarea, [contenteditable], time, [id^="DndLiveRegion"]';

    // Names of standards and products, and of keys as the keyboard prints them (a sortable list's
    // screen reader instructions say "Space" and "Escape"), stay as they are in Mongolian.
    const KEPT = new Set([
      'API',
      'URL',
      'SEO',
      'HTML',
      'PDF',
      'ZIP',
      'JSON',
      'ID',
      'Excel',
      'Space',
      'Escape',
      'Enter',
    ]);

    // Core's shell and table controls, named in English by core (a core gap).
    const CORE = new Set([
      'Collapse sidebar',
      'Resize sidebar',
      'breadcrumb',
      'Columns',
      'Select all rows',
      'Select row',
      'Remove',
      'Clear all',
    ]);

    const words = new Set<string>();

    const scan = (text: string | null) => {
      // A word after a slash is an address, such as /posts in a hint; one in braces is a
      // placeholder, such as {date}, and one after ? or & a query parameter: they stay as typed.
      for (const [word] of (text ?? '').matchAll(/(?<![/\w{?&])[A-Za-z]{3,}/gu)) {
        if (!KEPT.has(word)) words.add(word);
      }
    };

    for (const root of document.querySelectorAll('main, [role="dialog"], [role="complementary"]')) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);

      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.parentElement?.closest(DATA)) scan(node.textContent);
      }

      for (const element of root.querySelectorAll('[aria-label], [placeholder], [title]')) {
        for (const name of ['aria-label', 'placeholder', 'title']) {
          const value = element.getAttribute(name);

          if (!CORE.has(value ?? '')) scan(value);
        }
      }
    }

    return [...words].toSorted();
  });

/** The Latin words of names and addresses, which are data. */
const wordsOf = (texts: string[]) => texts.flatMap((text) => text.match(/[A-Za-z]{3,}/gu) ?? []);

test.use({ locale: 'mn-MN' });

test('every page reads in Mongolian', async ({ page, content }) => {
  test.setTimeout(180_000);

  const { website } = await newWebsite(content, 'Мэдээ', { kind: 'news' });

  // Slugs are made from the names in Latin letters, and a menu is named by its code: data too.
  const records = [
    await content.posts.create({ websiteId: website.id, title: 'Сонгууль', status: 'published' }),
    await content.pages.create({ websiteId: website.id, name: 'Бидний тухай' }),
    await content.categories.create({ websiteId: website.id, name: 'Дэлхий' }),
    await content.tags.create({ websiteId: website.id, name: 'Спорт' }),
    { slug: 'main' },
    // Since 0030 a menu in use is named after its code, as Main.
    { slug: 'Main' },
  ];

  // An entry with no address gets one from its label.
  const menu = await content.menus.create({ websiteId: website.id, label: 'Нүүр', kind: 'main' });

  records.push({ slug: menu.url });
  await page.addInitScript(() => {
    localStorage.setItem('erxes:ui:language', JSON.stringify('mn'));
  });

  // The owner shows as each record's author and on Members by name and email, and other specs'
  // websites in the sidebar: data. Those specs run alongside and add websites, so their names
  // are read again on each page, those already deleted from the activity log.
  const data = new Set(
    wordsOf([...records.map((r) => r.slug), OWNER.firstName, OWNER.lastName, OWNER.email]),
  );

  const found: Record<string, string[]> = {};

  const read = async (where: string) => {
    // Lists and forms load their rows and labels after the frame.
    await atRest(page);

    const logged = await content.activity.list({ websiteId: website.id, perPage: 200 });

    const websites = new Set(
      wordsOf([
        ...(await content.websites.list()).map((item) => item.name),
        ...logged.items.map((entry) => entry.objectName),
      ]),
    );

    const words = (await englishIn(page)).filter((word) => !data.has(word) && !websites.has(word));

    if (words.length) found[where] = words;
  };

  await page.goto('/content/cms');
  await expect(page.getByRole('link', { name: website.name }).first()).toBeVisible();
  await read('websites');

  for (const [path, add] of [
    ['reports', null],
    ['reports/posts', null],
    ['reports/writers', null],
    ['reports/health', null],
    ['activity', null],
    ['posts', 'Шинэ нийтлэл'],
    ['pages', 'Шинэ хуудас'],
    ['categories', 'Шинэ ангилал'],
    ['tags', 'Шинэ шошго'],
    ['media', null],
    ['menus', 'Шинэ мөр'],
    ['settings', null],
    ['settings/details', null],
    ['settings/languages', null],
    ['settings/posts', null],
    ['settings/post-types', 'Шинэ нийтлэлийн төрөл'],
    ['settings/custom-fields', 'Шинэ бүлэг'],
    ['settings/media', null],
    ['settings/search', null],
    ['settings/members', null],
    ['settings/roles', null],
    ['settings/api', 'Портал солих'],
  ] as const) {
    await page.goto(`/content/cms/${website.id}/${path}`);
    await expect(page.locator('main')).not.toBeEmpty();
    await read(path);

    if (add) {
      await page.getByRole('main').getByText(add, { exact: true }).first().click();
      await read(`${path}: ${add}`);
      await page.keyboard.press('Escape');
    }
  }

  // A website with no portal yet offers to pick one: a new one, or one made in Settings › Portals.
  const { website: bare } = await newWebsite(content, 'Сонин', { portal: false });

  await page.goto(`/content/cms/${bare.id}/settings/api`);
  await expect(page.getByRole('button', { name: 'Порталыг хадгалах' })).toBeVisible();
  await read('settings/api: no portal');
  await page.getByRole('radio', { name: 'Байгаа портал' }).click();
  await read('settings/api: existing portal');

  expect(found).toEqual({});
});
