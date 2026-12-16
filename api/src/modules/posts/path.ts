import type { Website } from '../access.ts';

type UrlSettings = Pick<Website, 'publicUrl' | 'postUrlField' | 'postUrlPrefix'>;

type PostRef = { id: string; number?: number; slug: string };

/** A post's address on its website (`/blog/opening-hours`), by the website's post URL setting. */
export const postPath = (website: Pick<Website, 'postUrlField' | 'postUrlPrefix'>, post: PostRef) =>
  `${website.postUrlPrefix}/${String(post[website.postUrlField] ?? post.id)}`;

/**
 * The post's full address on the website (`https://news.mn/blog/opening-hours`), or null while
 * the website has no address. An address saved without a scheme is taken as https.
 */
export const postUrl = (website: UrlSettings, post: PostRef) => {
  const base = website.publicUrl.trim().replace(/\/+$/u, '');

  if (!base) return null;

  return `${/^https?:\/\//iu.test(base) ? base : `https://${base}`}${postPath(website, post)}`;
};
