import type { Website } from '../access.ts';

/** A post's address on its website (`/blog/opening-hours`), by the website's post URL setting. */
export const postPath = (
  website: Pick<Website, 'postUrlField' | 'postUrlPrefix'>,
  post: { id: string; number?: number; slug: string },
) => `${website.postUrlPrefix}/${String(post[website.postUrlField] ?? post.id)}`;
