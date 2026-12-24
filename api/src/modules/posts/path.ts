import type { Website } from '../access.ts';

type PathSettings = Pick<Website, 'postUrlField' | 'postUrlPrefix' | 'language' | 'languagePaths'>;

type UrlSettings = PathSettings & Pick<Website, 'publicUrl'>;

type PostRef = { id: string; number?: number; slug: string };

/**
 * Where a post address names its language: `/{language}/article` gives `/en/article/…`, or the
 * website's own name for the language (`languagePaths`, `zh_cn` → `/cn/article/…`).
 */
const LANGUAGE_PLACEHOLDER = '{language}';

/**
 * A post's address on its website (`/blog/opening-hours`), by the website's post URL setting, in
 * `language` (the website's own by default) where the prefix has `{language}`.
 */
export const postPath = (website: PathSettings, post: PostRef, language = website.language) =>
  `${website.postUrlPrefix.replaceAll(
    LANGUAGE_PLACEHOLDER,
    website.languagePaths[language] ?? language,
  )}/${String(post[website.postUrlField] ?? post.id)}`;

/**
 * The post's full address on the website (`https://news.mn/blog/opening-hours`), or null while
 * the website has no address. An address saved without a scheme is taken as https.
 */
export const postUrl = (website: UrlSettings, post: PostRef, language = website.language) => {
  const base = website.publicUrl.trim().replace(/\/+$/u, '');

  if (!base) return null;

  return `${/^https?:\/\//iu.test(base) ? base : `https://${base}`}${postPath(website, post, language)}`;
};
