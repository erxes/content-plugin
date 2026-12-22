import { ORPCError } from '@orpc/server';
import type { Website } from './access.ts';

/** Whether the website is a newsroom, with the review step, banners, watermark and dateline. */
export const isNewsroom = (website: Pick<Website, 'kind'>) => website.kind === 'news';

/** Refuses a newsroom's tool, such as the review step, on a company's website. */
export const requireNewsroom = <W extends Pick<Website, 'kind'>>(website: W, tool: string) => {
  if (!isNewsroom(website)) {
    throw new ORPCError('BAD_REQUEST', { message: `${tool} is for news websites` });
  }

  return website;
};
