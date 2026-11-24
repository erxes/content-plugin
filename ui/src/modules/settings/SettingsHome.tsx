import { IconChevronRight } from '@tabler/icons-react';
import { Link } from 'react-router-dom';
import { useT } from '~/i18n/i18n.ts';
import { humanize, languageName } from '~/lib/format.ts';
import type { Website } from '~/lib/types.ts';
import { type SectionId, settingsByGroup, settingsPath } from './sections.ts';

/** One line per page: what it is set to now. */
const useSummaries = (website: Website): Record<SectionId, string> => {
  const t = useT();

  const appearance =
    website.siteLogo && website.favicon
      ? t('Logo and favicon set')
      : website.siteLogo
        ? t('Logo set, no favicon')
        : website.favicon
          ? t('Favicon set, no logo')
          : t('No logo or favicon yet');

  const api = !website.portalApiEnabled
    ? t('Off')
    : !website.portalId
      ? t('No portal yet')
      : website.portalAccess === 'write'
        ? t('On: reads and adds content')
        : t('On: reads published content');

  return {
    details: website.domain || t('No domain yet'),
    appearance,
    languages: website.languages.map((code) => t(languageName(code))).join(', '),
    posts: website.allowComments
      ? t('New posts start as {{status}} · comments on', {
          status: t(humanize(website.defaultPostStatus)),
        })
      : t('New posts start as {{status}}', { status: t(humanize(website.defaultPostStatus)) }),
    search: website.metaTitle || t('No SEO title yet'),
    permissions:
      website.accessPolicy === 'open'
        ? t('Every member with content access')
        : t('{{number}} assigned members', { number: website.memberIds.length }),
    api,
  };
};

/** `settings`: every settings page by group, each with what it is set to now. */
export const SettingsHome = ({ website }: { website: Website }) => {
  const t = useT();
  const summaries = useSummaries(website);

  return (
    <div className="flex flex-col gap-6">
      {settingsByGroup().map(({ group, sections }) => (
        <section key={group} className="flex flex-col gap-2" aria-label={t(group)}>
          <h2 className="text-sm font-medium text-muted-foreground">{t(group)}</h2>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {sections.map(({ id, name, icon: Icon }) => (
              <li key={id}>
                <Link
                  to={settingsPath(website.id, id)}
                  className="group flex h-full items-center gap-3 rounded-lg border bg-background p-3 transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <span
                    className="grid size-9 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary-text"
                    aria-hidden
                  >
                    <Icon className="size-4" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-sm font-medium">{t(name)}</span>
                    <span className="truncate text-xs text-muted-foreground">{summaries[id]}</span>
                  </span>
                  <IconChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
};
