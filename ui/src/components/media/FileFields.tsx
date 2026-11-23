import {
  IconFile,
  IconFileTypePdf,
  IconMovie,
  IconMusic,
  IconPaperclip,
  IconPhoto,
  IconReplace,
  IconX,
  type Icon,
} from '@tabler/icons-react';
import { Button, readImage, Spinner } from 'erxes-ui';
import type { ReactNode } from 'react';
import { useFormContext } from 'react-hook-form';
import { FormField } from '~/components/FormFields.tsx';
import { useT } from '~/i18n/i18n.ts';
import { fileKind, fileSize, filesOf, oneFile } from '~/lib/files.ts';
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

const KIND_ICONS: Record<ReturnType<typeof fileKind>, Icon> = {
  image: IconPhoto,
  video: IconMovie,
  audio: IconMusic,
  pdf: IconFileTypePdf,
  file: IconFile,
};

/** A stored file: its icon, its name opening it, its size, and what can be done with it. */
const FileRow = ({ file, actions }: { file: Attachment; actions: ReactNode }) => {
  const t = useT();
  const KindIcon = KIND_ICONS[fileKind(file)];

  return (
    <li className="flex items-center gap-3 rounded-md border px-3 py-2">
      <KindIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <a
          href={readImage(file.url)}
          target="_blank"
          rel="noreferrer"
          className="block truncate text-sm font-medium hover:underline"
        >
          {file.name || t('File')}
        </a>
        {file.size !== undefined && (
          <p className="text-xs text-muted-foreground">{fileSize(file.size)}</p>
        )}
      </div>
      {actions}
    </li>
  );
};

const RemoveButton = ({ file, onClick }: { file: Attachment; onClick: () => void }) => {
  const t = useT();

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={t('Remove {{name}}', { name: file.name || t('File') })}
      onClick={onClick}
    >
      <IconX />
    </Button>
  );
};

/**
 * One file, of a kind (`accept`) or any, such as a post's video. Remove only clears the
 * field: the stored file stays in core, so Discard brings it back.
 */
export const FilePicker = ({
  label,
  accept,
  icon,
  value,
  onChange,
}: {
  label: string;
  /** Any file when left out. */
  accept?: string;
  icon: Icon;
  value: Attachment | null;
  onChange: (file: Attachment | null) => void;
}) => {
  const t = useT();
  const attacher = useAttach({ accept, onFile: onChange });

  return (
    <fieldset aria-label={t(label)}>
      {attacher.input}
      {value ? (
        <ul>
          <FileRow
            file={value}
            actions={
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t('Replace {{name}}', { name: value.name || t('File') })}
                  disabled={attacher.uploading}
                  onClick={attacher.choose}
                >
                  {attacher.uploading ? <Spinner size="sm" /> : <IconReplace />}
                </Button>
                <RemoveButton file={value} onClick={() => onChange(null)} />
              </>
            }
          />
        </ul>
      ) : (
        <DropZone attacher={attacher} icon={icon} label="Upload a file" />
      )}
    </fieldset>
  );
};

/** One file of a kind: `video/*`, `audio/*`. */
export const FileField = ({
  accept,
  icon,
  ...props
}: FieldProps & { accept: string; icon: Icon }) => (
  <FormField
    {...props}
    render={(field) => (
      <FilePicker
        label={props.label}
        accept={accept}
        icon={icon}
        value={oneFile(field.value)}
        onChange={field.onChange}
      />
    )}
  />
);

/** Files of any kind, in the order added. */
const FileList = ({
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
    multiple: true,
    onFile: (file) => onChange([...filesOf(getValues(name)), file]),
  });

  return (
    <fieldset aria-label={t(label)} className="space-y-2">
      {attacher.input}
      {files.length > 0 && (
        <ul className="space-y-2">
          {files.map((file, index) => (
            <FileRow
              key={file.url}
              file={file}
              actions={
                <RemoveButton
                  file={file}
                  onClick={() => onChange(files.filter((_, at) => at !== index))}
                />
              }
            />
          ))}
        </ul>
      )}
      <DropZone attacher={attacher} icon={IconPaperclip} label="Add files" multiple />
    </fieldset>
  );
};

/** Several files of any kind, such as a post's documents. */
export const FilesField = (props: FieldProps) => (
  <FormField
    {...props}
    render={(field) => (
      <FileList
        name={props.name}
        label={props.label}
        value={field.value}
        onChange={field.onChange}
      />
    )}
  />
);
