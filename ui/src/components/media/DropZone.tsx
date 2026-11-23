import type { Icon } from '@tabler/icons-react';
import { Button, Spinner } from 'erxes-ui';
import type { DragEvent } from 'react';
import { useState } from 'react';
import { useT } from '~/i18n/i18n.ts';
import type { Attacher } from './useAttach.tsx';

/** Only files: text or a link dragged from the page is not an upload. */
const carriesFiles = (event: DragEvent) => event.dataTransfer.types.includes('Files');

/** Where an empty file field takes its files: click to choose, or drop them on it. */
export const DropZone = ({
  attacher,
  icon: ZoneIcon,
  label,
  multiple = false,
  className,
}: {
  attacher: Attacher;
  icon: Icon;
  /** English source text, such as "Upload an image". */
  label: string;
  multiple?: boolean;
  /** Its size and layout; a full-width box 6rem tall without it. */
  className?: string;
}) => {
  const t = useT();
  const [over, setOver] = useState(false);

  const text = attacher.uploading ? 'Uploading…' : over ? 'Drop to upload' : label;

  return (
    <Button
      type="button"
      variant="dashed"
      disabled={attacher.uploading}
      onClick={attacher.choose}
      onDragOver={(event) => {
        if (!carriesFiles(event)) return;

        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        if (!carriesFiles(event)) return;

        event.preventDefault();
        setOver(false);
        attacher.attach(event.dataTransfer.files);
      }}
      className={className ?? 'h-24 w-full flex-col'}
    >
      {attacher.uploading ? <Spinner size="sm" /> : <ZoneIcon />}
      <span>{t(text)}</span>
      <span className="text-xs">{t(multiple ? 'or drop files here' : 'or drop a file here')}</span>
    </Button>
  );
};
