import { memberQueries } from '@erxes/core-contract/client';
import { IconHistory } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { memberName, Spinner, useFormat, useMembersById } from 'erxes-ui';
import { useState } from 'react';
import { FormCard } from '~/components/FormPage.tsx';
import { useT } from '~/i18n/i18n.ts';
import { orpc } from '~/orpc.ts';
import { FIELD_LABELS, type RevisionText, VersionDialog } from './VersionDialog.tsx';

/**
 * The post's saved versions in the language being edited, newest first: who saved each, when,
 * and what it changed. One opens to compare it with the version before and bring it back.
 */
export const HistoryCard = ({
  postId,
  language,
  isDefault,
  onRestore,
}: {
  postId: string;
  language: string;
  /** The default language's versions also keep the SEO text. */
  isDefault: boolean;
  onRestore: (text: RevisionText) => void;
}) => {
  const t = useT();
  const format = useFormat();
  const [open, setOpen] = useState<string | null>(null);
  const versions = useQuery(orpc.revisions.list.queryOptions({ input: { postId, language } }));

  const members = useMembersById(
    (versions.data ?? []).flatMap((version) => (version.userId ? [version.userId] : [])),
    memberQueries,
  );

  const savedBy = (userId: string | null) => {
    if (!userId) return t('Earlier version');

    const member = members.get(userId);

    return member ? memberName(member) : t('A team member');
  };

  return (
    <FormCard
      title="History"
      description="Each save that changed the text. Open one to see what changed or bring it back."
    >
      {versions.isPending ? (
        <Spinner />
      ) : versions.data?.length ? (
        <ul className="-mx-2 flex flex-col">
          {versions.data.map((version, index) => (
            <li key={version.id}>
              <button
                type="button"
                onClick={() => setOpen(version.id)}
                className="flex w-full items-start gap-3 rounded-md px-2 py-2 text-left text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring/70"
              >
                <IconHistory className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate">
                    {savedBy(version.userId)}
                    {index === 0 && (
                      <span className="text-muted-foreground"> · {t('Current')}</span>
                    )}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {version.changed.length
                      ? t('Changed {{fields}}', {
                          fields: version.changed.map((field) => t(FIELD_LABELS[field])).join(', '),
                        })
                      : t('First version')}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {format.dateTime(version.createdAt)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{t('No saved versions yet.')}</p>
      )}
      {open && (
        <VersionDialog
          id={open}
          isDefault={isDefault}
          onClose={() => setOpen(null)}
          onRestore={(text) => {
            setOpen(null);
            onRestore(text);
          }}
        />
      )}
    </FormCard>
  );
};
