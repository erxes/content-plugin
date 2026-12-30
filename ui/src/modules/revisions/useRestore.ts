import { useState } from 'react';
import type { RevisionText } from './VersionDialog.tsx';

/**
 * Loads a saved version into the form (`fill`), to save like any edit. The editor reads its
 * content once, so `restored` changes to open it anew; `renew` does so after any other change to
 * the whole form.
 */
export const useRestore = (fill: (text: RevisionText) => void) => {
  const [restored, setRestored] = useState(0);
  const renew = () => setRestored((count) => count + 1);

  const restore = (text: RevisionText) => {
    fill(text);
    renew();
  };

  return { restored, restore, renew };
};
