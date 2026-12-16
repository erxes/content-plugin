/** What a clicked link says about where it goes, as `linkLeaves` reads it. */
type ClickedLink = {
  href: string;
  /** The link's `target`, empty for this tab. */
  target: string;
  download: boolean;
  /** A modifier key or another button opens it elsewhere, such as in a new tab. */
  elsewhere: boolean;
};

/**
 * Whether following the link leaves the page in this tab, so its unsaved changes would be lost.
 * A link opened elsewhere, a download and a jump within the page keep the page as it is.
 */
export const linkLeaves = (link: ClickedLink, here: string) => {
  if (link.elsewhere || link.download || (link.target && link.target !== '_self')) return false;

  const to = new URL(link.href, here);
  const from = new URL(here);

  return !(to.origin === from.origin && to.pathname === from.pathname && to.search === from.search);
};
