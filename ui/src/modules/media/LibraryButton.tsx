import { IconLibraryPhoto } from '@tabler/icons-react';
import { Button } from 'erxes-ui';
import { lazy, Suspense, useState } from 'react';
import { useT } from '~/i18n/i18n.ts';
import type { LibraryFile } from '~/lib/types.ts';
import type { FileKind } from './files.ts';

/** Its own chunk: a form loads the library when a member opens it. */
export const LibraryPicker = lazy(async () => ({
  default: (await import('./LibraryPicker.tsx')).LibraryPicker,
}));

/** "Choose from library": opens the website's files, and hands over the ones picked. */
export const LibraryButton = ({
  websiteId,
  kinds,
  multiple,
  onPick,
}: {
  websiteId: string;
  kinds?: FileKind[];
  multiple?: boolean;
  onPick: (files: LibraryFile[]) => void;
}) => {
  const t = useT();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        <IconLibraryPhoto />
        {t('Choose from library')}
      </Button>
      {open && (
        <Suspense fallback={null}>
          <LibraryPicker
            websiteId={websiteId}
            kinds={kinds}
            multiple={multiple}
            onClose={() => setOpen(false)}
            onPick={(files) => {
              setOpen(false);
              onPick(files);
            }}
          />
        </Suspense>
      )}
    </>
  );
};
