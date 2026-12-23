import type { BrowserContext } from '@playwright/test';
import { readFile } from 'node:fs/promises';

/** Core's web asks Google Fonts for these; each comes from its Fontsource package. */
const FAMILIES = new Map([
  ['Inter', import.meta.resolve('@fontsource-variable/inter/opsz.css')],
  ['Roboto Mono', import.meta.resolve('@fontsource-variable/roboto-mono/wght.css')],
]);

/** Where the served stylesheets point a family's files: `<FILES><family>/<file>`. */
const FILES = 'https://fonts.gstatic.com/fontsource/';

/** A family's @font-face rules under the name core's CSS uses, its files on `FILES`. */
const fontFaces = async (family: string, stylesheet: string) => {
  const css = await readFile(new URL(stylesheet), 'utf8');

  return css
    .replaceAll(`'${family} Variable'`, `'${family}'`)
    .replaceAll('url(./files/', `url(${FILES}${encodeURIComponent(family)}/`);
};

/** The packaged file a `FILES` address names, if it names one. */
const fileOf = (url: string) => {
  const [family = '', name = ''] = url.slice(FILES.length).split('/');
  const stylesheet = FAMILIES.get(decodeURIComponent(family));

  return stylesheet && /^[\w-]+\.woff2$/u.test(name)
    ? new URL(`./files/${name}`, stylesheet)
    : undefined;
};

/**
 * Serves the fonts core's web loads from Google from the Fontsource packages instead, so a run
 * never waits on, or fails with, the internet. A family or file it doesn't know fails the
 * request, which the console check reports.
 */
export const serveGoogleFonts = async (context: BrowserContext) => {
  await context.route('https://fonts.googleapis.com/**', async (route) => {
    const families = new URL(route.request().url()).searchParams
      .getAll('family')
      .map((family) => family.split(':')[0] ?? family);

    const known = families.flatMap((family) => {
      const stylesheet = FAMILIES.get(family);

      return stylesheet ? [fontFaces(family, stylesheet)] : [];
    });

    if (known.length !== families.length) return route.abort('blockedbyclient');

    return route.fulfill({
      contentType: 'text/css',
      headers: { 'access-control-allow-origin': '*' },
      body: (await Promise.all(known)).join('\n'),
    });
  });

  await context.route(`${FILES}**`, async (route) => {
    const file = fileOf(route.request().url());

    if (!file) return route.abort('blockedbyclient');

    return route.fulfill({
      contentType: 'font/woff2',
      headers: { 'access-control-allow-origin': '*' },
      body: await readFile(file),
    });
  });
};
