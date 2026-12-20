import type { APIRequestContext } from '@playwright/test';
import { z } from 'zod';
import { expect, expectAccessible, newWebsite, portalTokenOf, test } from './fixtures.ts';

/**
 * A PDF of `pages` A4 pages, each a filled box of its own width (no fonts to load), as a file the
 * browser picks.
 */
const pdfFile = (name: string, pages: number) => {
  const pageObjects = Array.from({ length: pages }, (_, at) => {
    const drawing = `0 0.4 0.8 rg 72 400 ${100 + at * 100} 300 re f`;

    return [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${4 + at * 2} 0 R >>`,
      `<< /Length ${drawing.length} >>\nstream\n${drawing}\nendstream`,
    ];
  });

  const kids = pageObjects.map((_, at) => `${3 + at * 2} 0 R`).join(' ');

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${kids}] /Count ${pages} >>`,
    ...pageObjects.flat(),
  ];

  const header = '%PDF-1.4\n';
  const bodies = objects.map((object, at) => `${at + 1} 0 obj\n${object}\nendobj\n`);

  const offsets = bodies.map(
    (_, at) => header.length + bodies.slice(0, at).reduce((sum, body) => sum + body.length, 0),
  );

  const xrefAt = header.length + bodies.join('').length;

  const xref = [
    `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`,
    ...offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`),
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`,
  ].join('');

  return {
    name,
    mimeType: 'application/pdf',
    buffer: Buffer.from(`${header}${bodies.join('')}${xref}`, 'latin1'),
  };
};

const PublicFile = z.object({ name: z.string(), publicUrl: z.string() });

const PublicPdf = z.object({ pdf: PublicFile, pages: z.array(PublicFile) }).nullable();

const PublicPosts = z.object({
  posts: z.array(z.object({ id: z.string(), pdfAttachment: PublicPdf })),
});

/** The website API's published posts, as a site's server reads them with its portal's token. */
const publicPosts = async (request: APIRequestContext, pluginURL: string, token: string) => {
  const response = await request.get(`${pluginURL}/portal/v1/posts`, {
    headers: { 'x-portal-token': token },
  });

  return PublicPosts.parse(await response.json()).posts;
};

const pageNames = (pdf: z.infer<typeof PublicPdf>) => pdf?.pages.map((page) => page.name);

test('a PDF added in the post editor shows on the website page by page', async ({
  page,
  errors,
  api,
  content,
  pluginURL,
}) => {
  const { website } = await newWebsite(content, 'PDF');
  const token = await portalTokenOf(api, content, website.id);

  await page.goto(`/content/cms/${website.id}/posts/add`);
  await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Lunch menu');
  // The Files card, and its PDF, are in the settings' Media tab.
  await page.getByRole('tab', { name: 'Media', exact: true }).click();

  const pdf = page.getByRole('group', { name: 'PDF', exact: true });

  await pdf.locator('input[type="file"]').setInputFiles(pdfFile('menu.pdf', 3));
  await expect(pdf.getByText('Pages on the website: 3')).toBeVisible();
  await expect(pdf.getByRole('img', { name: /^Page \d$/u })).toHaveCount(3);
  await expect(pdf.getByRole('link', { name: 'menu.pdf' })).toBeVisible();
  await expectAccessible(page);

  await page.getByRole('combobox', { name: 'Status', exact: true }).click();
  await page.getByRole('option', { name: 'Published' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/content/cms/${website.id}/posts$`));

  const [post] = await publicPosts(page.request, pluginURL, token);

  expect(post?.pdfAttachment?.pdf.name).toBe('menu.pdf');
  expect(pageNames(post?.pdfAttachment ?? null)).toEqual([
    'menu-page-001.webp',
    'menu-page-002.webp',
    'menu-page-003.webp',
  ]);

  // The website shows each page from its public address, with no token.
  const second = new URL(post?.pdfAttachment?.pages[1]?.publicUrl ?? '').pathname;
  const image = await page.request.get(`${pluginURL}${second}`);

  expect(image.status()).toBe(200);
  expect(image.headers()['content-type']).toBe('image/webp');

  // Reopened, the post still has it; a new PDF replaces it, and Remove takes it off.
  await page.goto(`/content/cms/${website.id}/posts/detail/${post?.id ?? ''}`);
  await page.getByRole('tab', { name: 'Media', exact: true }).click();
  await expect(pdf.getByText('Pages on the website: 3')).toBeVisible();
  await pdf.locator('input[type="file"]').setInputFiles(pdfFile('prices.pdf', 2));
  await expect(pdf.getByText('Pages on the website: 2')).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect
    .poll(async () =>
      pageNames((await publicPosts(page.request, pluginURL, token))[0]?.pdfAttachment ?? null),
    )
    .toEqual(['prices-page-001.webp', 'prices-page-002.webp']);

  await page.goto(`/content/cms/${website.id}/posts/detail/${post?.id ?? ''}`);
  await page.getByRole('tab', { name: 'Media', exact: true }).click();
  await pdf.getByRole('button', { name: 'Remove prices.pdf' }).click();
  await expect(pdf.getByRole('button', { name: /Upload a PDF/u })).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect
    .poll(async () => (await publicPosts(page.request, pluginURL, token))[0]?.pdfAttachment)
    .toBeNull();
  expect(errors).toEqual([]);
});

test('a PDF added in the page editor stays with the page', async ({ page, errors, content }) => {
  const { website } = await newWebsite(content, 'PDF page', { portal: false });

  await page.goto(`/content/cms/${website.id}/pages/detail`);
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Brochure');
  await page.getByRole('tab', { name: 'Media', exact: true }).click();

  const pdf = page.getByRole('group', { name: 'PDF', exact: true });

  await pdf.locator('input[type="file"]').setInputFiles(pdfFile('brochure.pdf', 2));
  await expect(pdf.getByText('Pages on the website: 2')).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/content/cms/${website.id}/pages/detail/.+`));

  await page.reload();
  await page.getByRole('tab', { name: 'Media', exact: true }).click();
  await expect(pdf.getByText('Pages on the website: 2')).toBeVisible();
  await expect(pdf.getByRole('img', { name: /^Page \d$/u })).toHaveCount(2);
  await expectAccessible(page);
  expect(errors).toEqual([]);
});
