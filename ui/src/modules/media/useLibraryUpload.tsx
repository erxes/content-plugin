import { useQueryClient } from '@tanstack/react-query';
import { useToast } from 'erxes-ui';
import { useRef, useState } from 'react';
import type { Uploader } from '~/components/media/useAttach.tsx';
import { useT } from '~/i18n/i18n.ts';
import { storeEach } from '~/lib/upload.ts';
import { orpc } from '~/orpc.ts';
import { useAddToLibrary } from './files.ts';

/** Uploads many files at once into a library's folder, and says how far it is. */
export const useLibraryUpload = (
  websiteId: string,
  folderId?: string,
): Uploader & { progress: { done: number; total: number } | null } => {
  const t = useT();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const addToLibrary = useAddToLibrary(websiteId);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const run = async (files: File[]) => {
    setProgress({ done: 0, total: files.length });

    const uploads = await storeEach(files, () =>
      setProgress((now) => now && { ...now, done: now.done + 1 }),
    );

    setProgress(null);
    addToLibrary(
      uploads.flatMap(({ stored }) => (stored ? [stored.url] : [])),
      folderId,
    );
    void queryClient.invalidateQueries({ queryKey: orpc.fileFolders.key() });

    const failed = uploads.filter((each) => each.stored === null);
    const [first] = failed;

    if (!first) return;

    toast({
      title: t('Could not upload {{names}}', {
        names: failed.map(({ file }) => file.name).join(', '),
      }),
      description: first.error instanceof Error ? t(first.error.message) : undefined,
      variant: 'destructive',
    });
  };

  const attach = (files: FileList | null) => {
    if (files?.length && !progress) void run([...files]);
  };

  return {
    progress,
    attach,
    uploading: progress !== null,
    choose: () => input.current?.click(),
    input: (
      <input
        ref={input}
        type="file"
        multiple
        className="hidden"
        aria-label={t('Upload files')}
        onChange={(event) => {
          attach(event.target.files);
          // The same file can be chosen again after it failed.
          event.target.value = '';
        }}
      />
    ),
  };
};
