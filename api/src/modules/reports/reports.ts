import { ORPCError } from '@orpc/server';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { reads } from '#/orpc.ts';
import { openWebsite, seesReports } from '../access.ts';
import { Paging } from '../inputs.ts';
import { AuditEntry, auditLogReport, auditPage } from './audit.ts';
import { HealthReport, healthReport } from './health.ts';
import { postsBehindProcedure } from './posts-behind.ts';
import { reportScope } from './scope.ts';
import { ReportInput, SharedReports, sharedReports } from './shared.ts';
import { writerProcedure } from './writer-report.ts';
import { WriterRow, writersReport } from './writers.ts';

export const Reports = SharedReports.extend({
  writers: z.array(WriterRow),
  /** Published posts now, whatever the range. */
  health: HealthReport,
  /** The range's latest events: who did what to which post, and when. */
  auditLog: z.array(AuditEntry),
});

/** Website reports cover everyone's posts, so only members given them may read them. */
const requireReports = (member: Parameters<typeof seesReports>[0]) => {
  if (!seesReports(member)) {
    throw new ORPCError('FORBIDDEN', { message: 'Reports need the reports.view permission' });
  }
};

/**
 * The website's reports over a range, for members given reports: output, views,
 * statuses, the most read posts, each writer's and each category's figures, when posts go live
 * and the posts missing something.
 */
const get = reads(PERMISSIONS.view)
  .route({
    summary:
      "Reports on a website between `from` and `to` (ISO date-times; all time without `from`), with weeks and hours in `timeZone` (IANA, default UTC): posts written and published against the range before, drafts and scheduled posts, views per day, posts per day, week or month, posts by status, the most read posts with their last 14 days, each author's and category's figures, posts published by weekday and hour, the published posts missing a thumbnail, category, excerpt, description, author or translation, posts moved to the Trash, restored and deleted forever, and the latest 20 things members and jobs did to posts. With `categoryId`, of that category's posts alone (`none` for posts in no category), without those deleted forever. Needs `reports.view`",
  })
  .input(ReportInput)
  .output(Reports)
  .handler(async ({ input, context: { tx, member } }) => {
    requireReports(member);

    const website = await openWebsite(tx, member, input.websiteId);
    const scope = await reportScope(tx, member, website.id, input);

    const [shared, writers, health, auditLog] = await Promise.all([
      sharedReports(scope),
      writersReport(scope),
      healthReport(scope, website),
      auditLogReport(scope),
    ]);

    return { ...shared, writers, health, auditLog };
  });

/** The range's audit log in full, a page at a time, for the report's Audit log page. */
const audit = reads(PERMISSIONS.view)
  .route({
    summary:
      "Everything members and jobs did to a website's posts between `from` and `to` (as `reports.get`), newest first, a page at a time: what happened to which post, who did it and when, with how many there are in all. Needs `reports.view`",
  })
  .input(ReportInput.and(Paging))
  .output(z.object({ items: z.array(AuditEntry), totalCount: z.number() }))
  .handler(async ({ input, context: { tx, member } }) => {
    requireReports(member);

    const website = await openWebsite(tx, member, input.websiteId);

    return auditPage(await reportScope(tx, member, website.id, input), input);
  });

export const reportProcedures = {
  get,
  audit: { list: audit },
  posts: { list: postsBehindProcedure },
  writers: { get: writerProcedure },
};
