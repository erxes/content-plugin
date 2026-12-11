import { ORPCError } from '@orpc/server';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { reads } from '#/orpc.ts';
import { openWebsite, seesAllAuthors } from '../access.ts';
import { Id } from '../inputs.ts';
import { CategoryRow, categoriesReport } from './categories.ts';
import { HealthReport, healthReport } from './health.ts';
import { reportScope } from './scope.ts';
import { WriterRow, writersReport } from './writers.ts';

export const Reports = z.object({
  /** The first day views are counted from, when the range starts before daily views are kept. */
  viewsSince: z.string().nullable(),
  writers: z.array(WriterRow),
  categories: z.array(CategoryRow),
  /** Published posts now, whatever the range. */
  health: HealthReport,
});

/**
 * The website's reports over a range, for members who see everyone's posts: each writer's and
 * each category's posts and views, and the published posts missing something.
 */
const get = reads(PERMISSIONS.view)
  .route({
    summary:
      "Reports on a website between `from` and `to` (ISO date-times; all time without `from`): each author's posts published, drafts and views with their most read post, each category's posts published and views, and the published posts missing a thumbnail, category, excerpt, SEO description, author or translation. Needs `all_authors`",
  })
  .input(
    z
      .object({
        websiteId: Id,
        /** The range's start; omitted, since the website started. */
        from: z.date().optional(),
        /** The range's end; omitted, now. */
        to: z.date().optional(),
      })
      .refine(({ from, to }) => !from || !to || from <= to, 'The range ends before it starts'),
  )
  .output(Reports)
  .handler(async ({ input, context: { tx, member } }) => {
    if (!seesAllAuthors(member)) {
      throw new ORPCError('FORBIDDEN', { message: 'Reports need the all_authors permission' });
    }

    const website = await openWebsite(tx, member, input.websiteId);

    const scope = await reportScope(
      tx,
      member,
      website.id,
      input.from ?? null,
      input.to ?? new Date(),
    );

    const [writers, categories, health] = await Promise.all([
      writersReport(scope),
      categoriesReport(scope),
      healthReport(scope, website),
    ]);

    const asked = input.from?.toISOString().slice(0, 10);

    return {
      viewsSince: asked && scope.viewsFrom !== asked ? scope.viewsFrom : null,
      writers,
      categories,
      health,
    };
  });

export const reportProcedures = { get };
