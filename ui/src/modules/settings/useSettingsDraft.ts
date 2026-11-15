import { useState } from 'react';
import type { Website } from '~/lib/types.ts';
import { useSaveWebsite } from './useSaveWebsite.ts';

const pick = (website: Website) => ({
  name: website.name,
  description: website.description,
  domain: website.domain,
  publicUrl: website.publicUrl,
  metaTitle: website.metaTitle,
  metaDescription: website.metaDescription,
  defaultPostStatus: website.defaultPostStatus,
  allowComments: website.allowComments,
  postUrlField: website.postUrlField,
  postUrlPrefix: website.postUrlPrefix,
  language: website.language,
  languages: website.languages,
  accessPolicy: website.accessPolicy,
  memberIds: website.memberIds,
});

export type SettingsDraft = ReturnType<typeof pick>;

/**
 * The website's settings as edited on the page, saved together with Save in
 * the header. The default language is always one of its languages.
 */
export const useSettingsDraft = (website: Website) => {
  const save = useSaveWebsite();
  const [draft, setDraft] = useState(() => pick(website));
  const languages = draft.languages.includes(draft.language)
    ? draft.languages
    : [draft.language, ...draft.languages];

  return {
    draft,
    languages,
    set: (change: Partial<SettingsDraft>) => setDraft({ ...draft, ...change }),
    changed: JSON.stringify(draft) !== JSON.stringify(pick(website)),
    saving: save.isPending,
    save: () => save.mutate({ id: website.id, ...draft, languages }),
  };
};

export type SettingsForm = ReturnType<typeof useSettingsDraft>;
