import type { InfiniteData } from '@tanstack/react-query';

type Row = { id: string };

/** A loaded page of a list, in the language it was read in. */
type Page = { language: string; posts: Row[] };

/** What a save returns: some of a row's fields, the post's own. */
type Saved<P extends Page> = Partial<P['posts'][number]> & Row;

/**
 * A loaded page of posts with `saved` in its row's place. Only a page read in `language`, the
 * language the post saved in: a page in another language shows translations, which the save did
 * not return.
 */
export const pageWithSaved = <P extends Page>(page: P, saved: Saved<P>, language: string): P =>
  page.language === language && page.posts.some((row) => row.id === saved.id)
    ? {
        ...page,
        posts: page.posts.map((row) => (row.id === saved.id ? { ...row, ...saved } : row)),
      }
    : page;

/** Every loaded page of a list that loads as it scrolls, with `saved` in its row's place. */
export const pagesWithSaved = <P extends Page>(
  data: InfiniteData<P>,
  saved: Saved<P>,
  language: string,
): InfiniteData<P> => ({
  ...data,
  pages: data.pages.map((page) => pageWithSaved(page, saved, language)),
});
