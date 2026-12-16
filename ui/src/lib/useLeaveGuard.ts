import { useConfirm } from 'erxes-ui';
import { useEffect, useRef } from 'react';
import { z } from 'zod';
import { useT } from '~/i18n/i18n.ts';
import { linkLeaves } from './leaving.ts';

/** Marks the copy of the page's history entry that stands in front of the real one. */
const MARK = 'contentUnsaved';

/** Names the real entry under the copy, as `under` remembers it. */
const UNDER = 'contentUnder';

/** The router's state of the current history entry, which the guard adds its names to. */
const entry = (): object => {
  const state: unknown = window.history.state;

  return typeof state === 'object' && state !== null ? state : {};
};

/** The names the guard adds to an entry: `MARK` on the copy, `UNDER` on the real one. */
const Guarded = z.object({ [MARK]: z.boolean().optional(), [UNDER]: z.string().optional() });

const guarded = () => Guarded.safeParse(entry()).data;
const isMarked = () => Boolean(guarded()?.[MARK]);

/**
 * The entry under the marked copy. Back from the copy lands there, on the same page, so the guard
 * can ask before going on. Kept outside the hook: an editor remounts when its language changes,
 * and the copy stays.
 */
let under: string | undefined;

/** Puts a copy of this entry in front of it, so Back stays on the page and the guard can ask. */
const markEntry = () => {
  if (isMarked()) return;

  under = crypto.randomUUID();
  window.history.replaceState({ ...entry(), [UNDER]: under }, '');
  window.history.pushState({ ...entry(), [MARK]: true }, '');
};

const landedUnder = () => !isMarked() && under !== undefined && guarded()?.[UNDER] === under;

const clickedLink = (event: MouseEvent) => {
  const link = event.target instanceof Element ? event.target.closest('a[href]') : null;

  if (!(link instanceof HTMLAnchorElement)) return null;

  const leaves = linkLeaves(
    {
      href: link.href,
      target: link.target,
      download: link.hasAttribute('download'),
      elsewhere:
        event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey,
    },
    window.location.href,
  );

  return leaves ? link : null;
};

/**
 * Asks before the page's unsaved changes are lost: the browser asks when the tab closes or
 * reloads, and the page asks when a link or Back leaves it. Core's router has no blocker, so links
 * are caught before the router sees them, and Back is caught by a copy of the page's history entry.
 */
export const useLeaveGuard = (unsaved: boolean) => {
  const t = useT();
  const { confirm } = useConfirm();
  const leaving = useRef(false);

  useEffect(() => {
    const ask = (go: () => void) =>
      void confirm({
        message: t('Leave without saving?'),
        options: {
          description: t('Your changes on this page are not saved. Leaving loses them.'),
          okLabel: t('Leave'),
          cancelLabel: t('Stay'),
          variants: { ok: 'destructive' },
        },
      }).then(() => {
        leaving.current = true;

        return go();
      });

    // Saved, a Back from the copy lands on this same page: go on past it.
    if (!unsaved) {
      const skip = () => {
        if (landedUnder()) window.history.back();
      };

      window.addEventListener('popstate', skip);

      return () => window.removeEventListener('popstate', skip);
    }

    leaving.current = false;
    markEntry();

    const onUnload = (event: BeforeUnloadEvent) => {
      if (!leaving.current) event.preventDefault();
    };

    const onClick = (event: MouseEvent) => {
      const link = leaving.current ? null : clickedLink(event);

      if (!link) return;

      event.preventDefault();
      event.stopPropagation();
      ask(() => link.click());
    };

    const onBack = () => {
      if (leaving.current || !landedUnder()) return;

      markEntry();
      ask(() => window.history.go(-2));
    };

    window.addEventListener('beforeunload', onUnload);
    // Capturing, so the router's link never sees the click.
    document.addEventListener('click', onClick, true);
    window.addEventListener('popstate', onBack);

    return () => {
      window.removeEventListener('beforeunload', onUnload);
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('popstate', onBack);
    };
  }, [unsaved, confirm, t]);
};
