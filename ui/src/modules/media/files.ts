import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';
import { readImage } from 'erxes-ui';
import { nextPage } from '~/components/list/ListTable.tsx';
import { useAccess } from '~/lib/access.tsx';
import type { Attachment, Inputs, LibraryFile, Outputs } from '~/lib/types.ts';
import { useCrud } from '~/lib/useCrud.ts';
import { orpc } from '~/orpc.ts';

const PER_PAGE = 60;

export type FileKind = LibraryFile['kind'];

/** The core file an address names, `/core/v1/files/<id>/download`. */
const fileIdOf = (url: string) => /\/files\/([\w-]+)\/download/u.exec(url)?.[1];

/** An image at about `width` pixels, where the organisation's storage resizes; else in full. */
export const imageAt = (file: Pick<LibraryFile, 'url'>, width: number) =>
  `${readImage(file.url)}?width=${width}`;

/** A library file as a field keeps it, starting with what the library says about it. */
export const attachmentOf = (file: LibraryFile): Attachment => ({
  url: file.url,
  name: file.name,
  type: file.contentType,
  size: file.size,
  ...(file.alt && { alt: file.alt }),
  ...(file.caption && { caption: file.caption }),
  ...(file.credit && { credit: file.credit }),
});

/** The kinds of library file an `accept` list takes; undefined: any. */
export const kindsOf = (accept: string | undefined): FileKind[] | undefined => {
  const kinds = (['image', 'video', 'audio'] as const).filter((kind) =>
    accept?.includes(`${kind}/`),
  );

  return kinds.length ? kinds : undefined;
};

/** A website's library, newest first, a page at a time. */
export const useLibrary = (input: Omit<Inputs['files']['list'], 'page' | 'perPage'>) => {
  const query = useInfiniteQuery(
    orpc.files.list.infiniteOptions({
      input: (page: number) => ({ ...input, page, perPage: PER_PAGE }),
      initialPageParam: 1,
      getNextPageParam: nextPage(PER_PAGE),
    }),
  );

  return { query, files: query.data?.pages.flatMap((page) => page.files) ?? [] };
};

/** The website's folders, by name. */
export const useFolders = (websiteId: string) =>
  useQuery({
    ...orpc.fileFolders.list.queryOptions({ input: { websiteId } }),
    enabled: Boolean(websiteId),
  }).data ?? [];

export type Folder = Outputs['fileFolders']['list'][number];

/** The folder and the ones it is in, top first; empty for none. */
export const folderPath = (folders: Folder[], id: string | null | undefined): Folder[] => {
  const folder = folders.find((each) => each.id === id);

  return folder ? [...folderPath(folders, folder.parentId), folder] : [];
};

/** Whether the member may add files, as the API checks it (`files.add`). */
export const useCanUpload = () => {
  const { can } = useAccess();

  return [
    'post.publish',
    'post.submit',
    'post.edit',
    'website.manage',
    'file.manage',
    'banner.manage',
  ].some(can);
};

/** Files `files.add` takes at once. */
const AT_ONCE = 60;

/** Puts files just stored in core in the website's library. */
export const useAddToLibrary = (websiteId: string) => {
  const crud = useCrud(orpc.files.key());
  const add = useMutation(orpc.files.add.mutationOptions(crud));
  const canUpload = useCanUpload();

  return (urls: string[], folderId?: string) => {
    const fileIds = urls.flatMap((url) => fileIdOf(url) ?? []);

    if (!websiteId || !canUpload) return;

    for (let at = 0; at < fileIds.length; at += AT_ONCE) {
      add.mutate({ websiteId, fileIds: fileIds.slice(at, at + AT_ONCE), folderId });
    }
  };
};

/** Whether the member may change the file: their own upload, or any with the right to. */
export const useCanChange = () => {
  const { can, userId } = useAccess();
  const manages = can('file.manage');

  return (file: Pick<LibraryFile, 'uploadedBy'>) =>
    manages || (userId !== undefined && file.uploadedBy === userId);
};

/**
 * Whether the member may select the file: for a change, or for a ZIP, which takes any file they
 * see.
 */
export const useCanSelect = () => {
  const { can } = useAccess();
  const canChange = useCanChange();
  const downloads = can('file.download');

  return (file: Pick<LibraryFile, 'uploadedBy'>) => downloads || canChange(file);
};
