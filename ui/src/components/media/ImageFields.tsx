import { IconPhoto, IconPhotoPlus, IconReplace, IconTrash } from '@tabler/icons-react';
import { Button, cn, Input, readImage, Spinner } from 'erxes-ui';
import { useLayoutEffect, useRef } from 'react';
import { FormField } from '~/components/FormFields.tsx';
import { useT } from '~/i18n/i18n.ts';
import { oneFile, type Place, placed } from '~/lib/files.ts';
import type { Attachment } from '~/lib/types.ts';
import { DropZone } from './DropZone.tsx';
import { RemoveButton } from './FileFields.tsx';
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
      alt={file.alt || file.name || t('Image')}
      className={cn('aspect-video w-full rounded-md border bg-muted object-contain', className)}
    />
  );
};

/** What the image shows, for readers who can't see it and for search engines. */
const AltInput = ({
  file,
  onChange,
}: {
  file: Attachment;
  onChange: (file: Attachment) => void;
}) => {
  const t = useT();

  return (
    <Input
      aria-label={t('Alt text')}
      placeholder={t('Describe the image')}
      maxLength={500}
      value={file.alt ?? ''}
      onChange={(event) => onChange({ ...file, alt: event.target.value })}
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
  withAlt = false,
  onChange,
}: {
  label: string;
  value: Attachment | null;
  fallback?: Attachment | null;
  /** Takes the image's description too. */
  withAlt?: boolean;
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
          {withAlt && value && <AltInput file={value} onChange={onChange} />}
          <div className="flex flex-wrap gap-2">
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
            {attacher.library}
            {value && (
              <Button type="button" variant="outline" size="sm" onClick={() => onChange(null)}>
                <IconTrash />
                {t('Remove')}
              </Button>
            )}
          </div>
        </>
      ) : (
        <>
          <DropZone attacher={attacher} icon={IconPhoto} label="Upload an image" />
          {attacher.library}
        </>
      )}
    </fieldset>
  );
};

/**
 * Images in their order, such as a custom field's gallery: each previewed, removed on its own,
 * and new ones added after them. Uploads finish one by one, so each joins the list as it then is.
 */
export const GalleryPicker = ({
  label,
  value,
  onChange,
}: {
  label: string;
  value: Attachment[];
  onChange: (files: Attachment[]) => void;
}) => {
  const t = useT();
  const latest = useRef(value);
  const places = useRef(new Map<string, Place>());

  useLayoutEffect(() => {
    latest.current = value;
  }, [value]);

  const attacher = useAttach({
    accept: IMAGES,
    multiple: true,
    // Uploads finish in any order; each image goes where it was picked.
    onFile: (file, place) => {
      // Picked from the library again.
      if (latest.current.some((each) => each.url === file.url)) return;

      places.current.set(file.url, place);
      latest.current = placed(latest.current, file, place, (each) => places.current.get(each.url));
      onChange(latest.current);
    },
  });

  return (
    <fieldset aria-label={t(label)} className="space-y-2">
      {attacher.input}
      {value.length > 0 && (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {value.map((file, index) => (
            <li key={file.url} className="relative space-y-1">
              <Preview file={file} />
              <AltInput
                file={file}
                onChange={(next) => onChange(value.map((each, at) => (at === index ? next : each)))}
              />
              <div className="absolute top-1 right-1 rounded-md bg-background/80">
                <RemoveButton
                  file={file}
                  onClick={() => onChange(value.filter((_, at) => at !== index))}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      <DropZone attacher={attacher} icon={IconPhotoPlus} label="Add images" multiple />
      {attacher.library}
    </fieldset>
  );
};

/**
 * An image kept as an attachment, such as a post's thumbnail or the website's logo; while empty
 * it shows `fallback`, the picture used in its place.
 */
export const ImageField = ({
  fallback,
  withAlt,
  ...props
}: FieldProps & { fallback?: Attachment | null; withAlt?: boolean }) => (
  <FormField
    {...props}
    render={(field) => (
      <ImagePicker
        label={props.label}
        value={oneFile(field.value)}
        fallback={fallback}
        withAlt={withAlt}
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
