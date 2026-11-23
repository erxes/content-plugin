import { useToast, useUpload } from 'erxes-ui';
import { useRef } from 'react';
import { useT } from '~/i18n/i18n.ts';
import { accepts } from '~/lib/files.ts';
import type { Attachment } from '~/lib/types.ts';

/** The files as a `FileList`, which erxes-ui's upload takes. */
const listOf = (files: File[]) => {
  const list = new DataTransfer();

  for (const file of files) list.items.add(file);

  return list.files;
};

/**
 * Uploads chosen or dropped files to core, through the host's file storage, and
 * hands each one over as an attachment once it is stored. Files the field doesn't
 * take are refused with a toast; a field of one file takes the first.
 */
export const useAttach = ({
  accept,
  multiple = false,
  onFile,
}: {
  accept?: string;
  multiple?: boolean;
  onFile: (file: Attachment) => void;
}) => {
  const t = useT();
  const { toast } = useToast();
  const { upload, isLoading } = useUpload();
  const input = useRef<HTMLInputElement>(null);

  const attach = (files: FileList | null) => {
    const all = Array.from(files ?? []);
    const taken = all.filter((file) => accepts(file, accept)).slice(0, multiple ? undefined : 1);
    const refused = all.find((file) => !accepts(file, accept));

    if (refused) {
      toast({
        title: t('{{name}} cannot go here', { name: refused.name }),
        description: t('Choose another kind of file.'),
        variant: 'destructive',
      });
    }

    if (!taken.length) return;

    upload({
      files: listOf(taken),
      afterUpload: ({ response, fileInfo }) =>
        onFile({ url: response, name: fileInfo.name, type: fileInfo.type, size: fileInfo.size }),
    });
  };

  return {
    attach,
    uploading: isLoading,
    /** Opens the browser's file picker. */
    choose: () => input.current?.click(),
    /** The hidden file input `choose` opens; render it once. */
    input: (
      <input
        ref={input}
        type="file"
        className="hidden"
        accept={accept}
        multiple={multiple}
        onChange={(event) => {
          attach(event.target.files);
          // The same file can be chosen again after it was removed.
          event.target.value = '';
        }}
      />
    ),
  };
};

export type Attacher = ReturnType<typeof useAttach>;
