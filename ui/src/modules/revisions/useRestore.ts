import { useState } from 'react';
import type { UseFormSetValue } from 'react-hook-form';
import type { PostDraft } from '~/lib/posts.ts';
import type { RevisionText } from './VersionDialog.tsx';

const FIELDS = ['title', 'content', 'excerpt', 'seoTitle', 'seoDescription'] as const;

/**
 * Loads a saved version into the post's form, to save like any edit; SEO text only in the
 * default language. The editor reads its content once, so `restored` changes to open it anew.
 */
export const useRestore = (setValue: UseFormSetValue<PostDraft>, isDefault: boolean) => {
  const [restored, setRestored] = useState(0);

  const restore = (text: RevisionText) => {
    for (const field of FIELDS) {
      if (isDefault || !field.startsWith('seo')) {
        setValue(field, text[field], { shouldDirty: true });
      }
    }

    setRestored((count) => count + 1);
  };

  return { restored, restore };
};
