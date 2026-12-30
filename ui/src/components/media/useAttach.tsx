import { useToast, useUpload } from 'erxes-ui';
import { type ReactNode, useRef } from 'react';
import { useT } from '~/i18n/i18n.ts';
import { accepts, type Place } from '~/lib/files.ts';
import type { Attachment, LibraryFile } from '~/lib/types.ts';
import { useFieldsWebsiteId, useMediaOn } from '~/lib/website.ts';
import { attachmentOf, kindsOf, useAddToLibrary } from '@/media/files.ts';
import { LibraryButton } from '@/media/LibraryButton.tsx';

/** The files as a `FileList`, which erxes-ui's upload takes. */
const listOf = (files: File[]) => {
  const list = new DataTransfer();

  for (const file of files) list.items.add(file);

  return list.files;
};

/** What a field takes files with: dropped ones, and the browser's file window. */
export interface Uploader {
  attach: (files: FileList | null) => void;
  uploading: boolean;
  choose: () => void;
  input: ReactNode;
}

/**
 * Uploads chosen or dropped files to core, through the host's file storage, and
 * hands each one over as an attachment once it is stored. Files the field doesn't
 * take are refused with a toast; a field of one file takes the first. What it uploads joins the
 * website's media library, and `library` is the button that picks from it.
 */
export const useAttach = ({
  accept,
  multiple = false,
  onFile,
}: {
  accept?: string;
  multiple?: boolean;
  /** Each stored file, with where it stood among the files picked with it. */
  onFile: (file: Attachment, place: Place) => void;
}) => {
  const t = useT();
  const { toast } = useToast();
  const { upload, isLoading } = useUpload();
  const input = useRef<HTMLInputElement>(null);
  const picks = useRef(0);
  const websiteId = useFieldsWebsiteId();
  const mediaOn = useMediaOn(websiteId);
  const addToLibrary = useAddToLibrary(websiteId);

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

    picks.current += 1;

    const pick = picks.current;

    // One upload each, so a file that finishes first still knows its place in the pick.
    for (const [index, file] of taken.entries()) {
      upload({
        files: listOf([file]),
        afterUpload: ({ response, fileInfo }) => {
          onFile({ url: response, name: fileInfo.name, type: fileInfo.type, size: fileInfo.size }, [
            pick,
            index,
          ]);
          addToLibrary([response]);
        },
      });
    }
  };

  const fromLibrary = (files: LibraryFile[]) => {
    picks.current += 1;

    for (const [index, file] of files.entries()) {
      onFile(attachmentOf(file), [picks.current, index]);
    }
  };

  return {
    attach,
    /** The button that picks from the website's library; null with no website, or its library off. */
    library:
      websiteId && mediaOn ? (
        <LibraryButton
          websiteId={websiteId}
          kinds={kindsOf(accept)}
          multiple={multiple}
          onPick={fromLibrary}
        />
      ) : null,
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
