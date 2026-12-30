import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { redirects } from '#/db/schema/addresses.ts';
import { pathOf, Redirect } from '../redirects/redirects.ts';
import { siteReads } from './site.ts';

const list = siteReads
  .route({
    method: 'GET',
    path: '/redirects',
    summary: 'Old addresses that open another',
    description:
      'Ask with `path`, the address a visitor opened, before you answer 404; without it, every redirect. Send the visitor to `toUrl` with a 308.',
  })
  .input(z.object({ path: z.string().min(1).max(2000).transform(pathOf).optional() }))
  .output(z.array(Redirect.pick({ fromPath: true, toUrl: true })))
  .handler(({ input, context: { tx, website } }) =>
    tx
      .select({ fromPath: redirects.fromPath, toUrl: redirects.toUrl })
      .from(redirects)
      .where(
        and(
          eq(redirects.websiteId, website.id),
          input.path ? eq(redirects.fromPath, input.path) : undefined,
        ),
      )
      .orderBy(asc(redirects.fromPath)),
  );

export const publicRedirects = { redirects: { list } };
