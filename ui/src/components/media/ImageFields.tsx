import {
  IconArrowLeft,
  IconArrowRight,
  IconPhoto,
  IconReplace,
  IconTrash,
  IconX,
} from '@tabler/icons-react';
import { Button, cn, readImage, Spinner } from 'erxes-ui';
import { useFormContext } from 'react-hook-form';
import { FormField } from '~/components/FormFields.tsx';
import { useT } from '~/i18n/i18n.ts';
import { filesOf, oneFile } from '~/lib/files.ts';
import { move } from '~/lib/tree.ts';
import type { Attachment } from '~/lib/types.ts';
import { DropZone } from './DropZone.tsx';
import { useAttach } from './useAttach.tsx';

interface FieldProps {
  /** The form value's path. */
  name: string;
  /** English source text, as `hint`. */
  label: string;
  hint?: string;
  /** For a card whose title already names its one field. */
  hideLabel?: boolean;
}

const IMAGES = 'image/*';

/** The whole image, fitted in a 16:9 frame: a member sees all of what they picked, uncut. */
const Preview = ({ file, className }: { file: Attachment; className?: string }) => {
  const t = useT();

  return (
    <img
      src={readImage(file.url)}
      alt={file.name || t('Image')}
      className={cn('aspect-video w-full rounded-md border bg-muted object-contain', className)}
    />
  );
};

/**
 * One image, previewed. Remove only clears the field: the stored file stays in
 * core, so Discard brings it back and copies of the post keep theirs. With a
 * `fallback`, an empty field shows that picture, as the website does, and
 * Replace puts one of its own in its place.
 */
export const ImagePicker = ({
  label,
  value,
  fallback = null,
  onChange,
}: {
  label: string;
  value: Attachment | null;
  fallback?: Attachment | null;
  onChange: (file: Attachment | null) => void;
}) => {
  const t = useT();
  const attacher = useAttach({ accept: IMAGES, onFile: onChange });
  const shown = value ?? fallback;

  return (
    <fieldset aria-label={t(label)} className="space-y-2">
      {attacher.input}
      {shown ? (
        <>
          <Preview file={shown} />
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={attacher.uploading}
              onClick={attacher.choose}
            >
              {attacher.uploading ? <Spinner size="sm" /> : <IconReplace />}
              {t('Replace')}
            </Button>
            {value && (
              <Button type="button" variant="outline" size="sm" onClick={() => onChange(null)}>
                <IconTrash />
                {t('Remove')}
              </Button>
            )}
          </div>
        </>
      ) : (
        <DropZone attacher={attacher} icon={IconPhoto} label="Upload an image" />
      )}
    </fieldset>
  );
};

/**
 * An image kept as an attachment, such as a post's thumbnail or the website's logo; while empty
 * it shows `fallback`, the picture used in its place.
 */
export const ImageField = ({
  fallback,
  ...props
}: FieldProps & { fallback?: Attachment | null }) => (
  <FormField
    {...props}
    render={(field) => (
      <ImagePicker
        label={props.label}
        value={oneFile(field.value)}
        fallback={fallback}
        onChange={field.onChange}
      />
    )}
  />
);

/** An image kept as its address only, such as a page's cover. */
export const ImageUrlField = (props: FieldProps) => (
  <FormField
    {...props}
    render={(field) => (
      <ImagePicker
        label={props.label}
        value={
          typeof field.value === 'string' && field.value
            ? { url: field.value, name: '', type: '' }
            : null
        }
        onChange={(file) => field.onChange(file?.url ?? '')}
      />
    )}
  />
);

/** The images in order, each movable and removable, and room for more. */
const Gallery = ({
  name,
  label,
  value,
  onChange,
}: {
  name: string;
  label: string;
  value: unknown;
  onChange: (files: Attachment[]) => void;
}) => {
  const t = useT();
  const { getValues } = useFormContext();
  const files = filesOf(value);

  // Files finish one by one, so each is added to the list as it is then.
  const attacher = useAttach({
    accept: IMAGES,
    multiple: true,
    onFile: (file) => onChange([...filesOf(getValues(name)), file]),
  });

  return (
    <fieldset aria-label={t(label)} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {attacher.input}
      {files.map((file, index) => (
        <figure key={file.url} className="relative">
          <Preview file={file} />
          <div className="absolute top-1 right-1 flex gap-1">
            <Button
              type="button"
              variant="overlay"
              size="icon"
              aria-label={t('Move earlier')}
              disabled={index === 0}
              onClick={() => onChange(move(files, index, -1))}
            >
              <IconArrowLeft />
            </Button>
            <Button
              type="button"
              variant="overlay"
              size="icon"
              aria-label={t('Move later')}
              disabled={index === files.length - 1}
              onClick={() => onChange(move(files, index, 1))}
            >
              <IconArrowRight />
            </Button>
            <Button
              type="button"
              variant="overlay"
              size="icon"
              aria-label={t('Remove {{name}}', { name: file.name || t('Image') })}
              onClick={() => onChange(files.filter((_, at) => at !== index))}
            >
              <IconX />
            </Button>
          </div>
        </figure>
      ))}
      <DropZone
        attacher={attacher}
        icon={IconPhoto}
        label="Add images"
        multiple
        className="aspect-video h-auto w-full flex-col"
      />
    </fieldset>
  );
};

/** Several images in the order readers see them, such as a post's gallery. */
export const ImagesField = (props: FieldProps) => (
  <FormField
    {...props}
    render={(field) => (
      <Gallery
        name={props.name}
        label={props.label}
        value={field.value}
        onChange={field.onChange}
      />
    )}
  />
);
