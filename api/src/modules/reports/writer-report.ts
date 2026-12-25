import { ORPCError } from '@orpc/server';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { reads } from '#/orpc.ts';
import { openWebsite, seesReports } from '../access.ts';
import { Id } from '../inputs.ts';
import { reportScope } from './scope.ts';
import { ReportInput, SharedReports, sharedReports } from './shared.ts';
import { activityReport } from './timeline.ts';
import {
  HistoryEntry,
  historyReport,
  OpenDraft,
  openDraftsReport,
  Quality,
  qualityReport,
} from './writer.ts';
import { isWriting, writersReport } from './writers.ts';

/** A figure averaged over the writers, to one decimal. */
const perWriter = (total: number, writers: number) =>
  writers ? Math.round((total / writers) * 10) / 10 : 0;

const WriterReport = SharedReports.extend({
  /**
   * Their place by views among the members with posts in the range, and how many there are; the
   * website's own posts and an old site's authors don't count.
   */
  rank: z.number().nullable(),
  writers: z.number(),
  /** What a writer averages in the range: posts going live, views and words. */
  desk: z.object({ published: z.number(), views: z.number(), averageWords: z.number() }),
  /** What a writer averages going live in each of `activity`'s bars. */
  deskPublished: z.array(z.number()),
  /** Theirs, and what a writer averages. */
  quality: z.object({ theirs: Quality, desk: Quality }),
  history: z.array(HistoryEntry),
  openDrafts: z.array(OpenDraft),
});

/**
 * One member's report as a writer over a range, against what the website's writers average:
 * theirs to see, and everyone's to members who see all posts.
 */
export const writerProcedure = reads(PERMISSIONS.view)
  .route({
    summary:
      "One member's report as a writer on a website between `from` and `to` (as `reports.get`): their posts written and published against the range before, views and their rank, posts per day, week or month against the writers' average, by status and category, most read, by weekday and hour, how complete they are against the average, what they saved and published, and their open drafts; with `categoryId`, in that category alone. A member's own, or anyone's with `reports.view`",
  })
  .input(ReportInput.and(z.object({ authorId: Id })))
  .output(WriterReport)
  .handler(async ({ input, context: { tx, member } }) => {
    if (input.authorId !== member.userId && !seesReports(member)) {
      throw new ORPCError('FORBIDDEN', { message: "Another writer's report needs reports.view" });
    }

    const website = await openWebsite(tx, member, input.websiteId);
    const scope = await reportScope(tx, member, website.id, input);
    const theirs = { ...scope, author: input.authorId };
    // The averages cover every member's posts, which a writer sees only as these figures. The
    // website's own posts and an old site's authors are no writer to rank or average.
    const everyone = { ...scope, visible: undefined, members: true };

    const [shared, listed, team, deskQuality, quality, history, openDrafts] = await Promise.all([
      sharedReports(theirs),
      writersReport(everyone),
      activityReport(everyone),
      qualityReport(everyone),
      qualityReport(theirs),
      historyReport(theirs),
      openDraftsReport(theirs),
    ]);

    const writers = listed.filter(isWriting);
    const count = writers.length;

    const place = writers.findIndex(
      (row) => row.authorKind === 'member' && row.authorId === input.authorId,
    );

    const total = (key: 'published' | 'views') => writers.reduce((sum, row) => sum + row[key], 0);

    return {
      ...shared,
      rank: place < 0 ? null : place + 1,
      writers: count,
      desk: {
        published: perWriter(total('published'), count),
        views: perWriter(total('views'), count),
        averageWords: deskQuality.averageWords,
      },
      deskPublished: team.bars.map((bar) => perWriter(bar.published, count)),
      quality: {
        theirs: quality,
        desk: {
          published: perWriter(deskQuality.published, count),
          noThumbnail: perWriter(deskQuality.noThumbnail, count),
          noExcerpt: perWriter(deskQuality.noExcerpt, count),
          noCategory: perWriter(deskQuality.noCategory, count),
          averageWords: deskQuality.averageWords,
        },
      },
      history,
      openDrafts,
    };
  });
