import { IconLibraryPhoto } from '@tabler/icons-react';
import { type Editor, useToast } from 'erxes-ui';
import { type ComponentProps, Suspense, useState } from 'react';
import { attachmentOf, useAddToLibrary } from '@/media/files.ts';
import { LibraryPicker } from '@/media/LibraryButton.tsx';
import { useT } from '~/i18n/i18n.ts';
import type { LibraryFile } from '~/lib/types.ts';
import { storeFile } from '~/lib/upload.ts';
import { useFieldsWebsiteId, useMediaOn } from '~/lib/website.ts';

type EditorProps = ComponentProps<typeof Editor>;

type SlashItems = Extract<EditorProps['additionalSlashMenuItems'], (...args: never[]) => unknown>;

type BlockEditor = Parameters<SlashItems>[0];

const textIn = (tag: string, text: string) => {
  const element = document.createElement(tag);

  element.textContent = text;

  return element;
};

/** An image as the editor reads it back from a saved body, with its alt text and caption. */
const figureOf = (file: LibraryFile) => {
  const figure = document.createElement('figure');
  const image = document.createElement('img');
  const { url, alt, caption, credit } = attachmentOf(file);
  const under = [caption, credit].filter(Boolean).join(' · ');

  image.setAttribute('src', url);
  image.setAttribute('alt', alt ?? '');
  figure.append(image);

  if (under) figure.append(textIn('figcaption', under));

  return figure;
};

/** Several images picked together become one gallery. */
const imagesHtml = (images: LibraryFile[]) => {
  const figures = images.map(figureOf);
  const [only] = figures;

  if (figures.length === 1 && only) return only.outerHTML;

  const gallery = document.createElement('div');

  gallery.className = 'erxes-editor-gallery';
  gallery.dataset.columns = '3';
  gallery.dataset.layout = 'grid';
  gallery.append(...figures);

  return gallery.outerHTML;
};

/** Puts the files after the block the cursor is in. */
const insertFiles = (editor: BlockEditor, files: LibraryFile[]) => {
  const images = files.filter((file) => file.kind === 'image');

  const others = files
    .filter((file) => file.kind !== 'image')
    .map((file) => ({
      type: file.kind === 'video' ? ('video' as const) : ('file' as const),
      props: { url: file.url, name: file.name, caption: file.caption },
    }));

  const blocks = [
    ...(images.length ? editor.tryParseHTMLToBlocks(imagesHtml(images)) : []),
    ...others,
  ];

  editor.insertBlocks(blocks, editor.getTextCursorPosition().block, 'after');
};

/**
 * The media library in the text editor: "/" offers it while the website has it on, and what is uploaded in the text joins
 * it. Without a website, the editor keeps its own upload.
 */
export const useEditorLibrary = () => {
  const t = useT();
  const { toast } = useToast();
  const websiteId = useFieldsWebsiteId();
  const mediaOn = useMediaOn(websiteId);
  const addToLibrary = useAddToLibrary(websiteId);
  const [target, setTarget] = useState<BlockEditor | null>(null);

  if (!websiteId) return { props: {}, picker: null };

  const slashItems: SlashItems = (editor) => [
    {
      title: t('Media library'),
      aliases: ['library', 'media', 'image', 'photo', 'зураг', 'сан'],
      group: editor.dictionary.slash_menu.image.group,
      icon: <IconLibraryPhoto />,
      onItemClick: () => setTarget(editor),
    },
  ];

  const uploadFile = async (file: File) => {
    try {
      const { url } = await storeFile(file);

      addToLibrary([url]);

      return url;
    } catch (error) {
      toast({
        title: t('Could not upload {{names}}', { names: file.name }),
        description: error instanceof Error ? t(error.message) : undefined,
        variant: 'destructive',
      });
      throw error;
    }
  };

  return {
    props: { ...(mediaOn && { additionalSlashMenuItems: slashItems }), uploadFile },
    picker: mediaOn && target && (
      <Suspense fallback={null}>
        <LibraryPicker
          websiteId={websiteId}
          multiple
          onClose={() => setTarget(null)}
          onPick={(files) => {
            setTarget(null);
            insertFiles(target, files);
          }}
        />
      </Suspense>
    ),
  };
};
