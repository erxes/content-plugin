import type { PluginJobDelivery } from '@erxes/core-contract';
import { verifyCoreEvent, verifyCoreJob } from '@erxes/plugin-sdk';
import type express from 'express';
import { z } from 'zod';
import { config, PLUGIN } from '#/config.ts';
import { JOBS } from '#/core.ts';
import { logger } from '#/logger.ts';
import { applyCustomerEvent } from '#/modules/customer-events.ts';
import { indexFiles } from '#/modules/files/index-job.ts';
import { notifySubscribers } from '#/modules/posts/notify.ts';
import { settleSchedule } from '#/modules/posts/schedule.ts';
import { sendReviewNotice } from '#/modules/reviews/notices.ts';
import { purgeTrash } from '#/modules/trash/purge.ts';
import { watermarkPost } from '#/modules/watermarks/job.ts';

// What core delivers: the manifest's jobs at /api/jobs/<name> and its subscribed events at
// /api/events. Anything but 2xx makes core retry, so each is safe to run again.

const PostJob = z.object({ postId: z.string() });

const RUNS: Record<string, (job: PluginJobDelivery) => Promise<void>> = {
  [JOBS.notifySubscribers]: (job) =>
    notifySubscribers(job.orgId, PostJob.parse(job.payload).postId),
  [JOBS.settleSchedule]: (job) => settleSchedule(job.orgId),
  [JOBS.watermark]: (job) => watermarkPost(job.orgId, PostJob.parse(job.payload).postId),
  [JOBS.reviewNotice]: (job) => sendReviewNotice(job.orgId, job.payload),
  [JOBS.indexFiles]: (job) => indexFiles(job.orgId),
  [JOBS.purgeTrash]: (job) => purgeTrash(job.orgId),
};

const bodyOf = (req: express.Request) => (typeof req.body === 'string' ? req.body : '');

export const coreJob = async (req: express.Request, res: express.Response) => {
  const job = await verifyCoreJob(req.headers.authorization, bodyOf(req), {
    coreUrl: config.coreUrl,
    plugin: PLUGIN,
  }).catch(() => null);

  if (!job) {
    res.status(401).json({ message: 'Only core runs jobs' });

    return;
  }

  const run = RUNS[job.name];

  if (!run) {
    res.status(404).json({ message: `No job ${job.name}` });

    return;
  }

  try {
    await run(job);
    res.sendStatus(204);
  } catch (error) {
    logger.error(
      { err: error, jobId: job.jobId, name: job.name, attempt: job.attempt },
      'job failed',
    );
    res.sendStatus(500);
  }
};

export const coreEvent = async (req: express.Request, res: express.Response) => {
  const event = await verifyCoreEvent(req.headers.authorization, bodyOf(req), {
    coreUrl: config.coreUrl,
    plugin: PLUGIN,
  }).catch(() => null);

  if (!event) {
    res.status(401).json({ message: 'Only core delivers events' });

    return;
  }

  try {
    const changed = await applyCustomerEvent(event);

    logger.info({ eventId: event.id, type: event.type, changed }, 'core event applied');
    res.sendStatus(204);
  } catch (error) {
    logger.error({ err: error, eventId: event.id, type: event.type }, 'core event failed');
    res.sendStatus(500);
  }
};
