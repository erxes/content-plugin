import { IconArrowBackUp } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Button, cn, Dialog, readImage, Spinner } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';
import { blocksOf } from '~/lib/pages.ts';
import type { Outputs } from '~/lib/types.ts';
import { plainText, type TextChange, textChanges } from '~/lib/revisions.ts';
import { orpc } from '~/orpc.ts';

type Version = Outputs['revisions']['get'];

type Field = Outputs['revisions']['list'][number]['changed'][number];

export type RevisionText = Version['previous'] & {};

/** Each kept field as the history names it. */
export type Labels = Record<Field, string>;

export const POST_LABELS: Labels = {
  title: 'Title',
  excerpt: 'Excerpt',
  content: 'Content',
  pageItems: 'Blocks',
  seoTitle: 'SEO title',
  seoDescription: 'SEO description',
};

export const PAGE_LABELS: Labels = { ...POST_LABELS, title: 'Name', excerpt: 'Description' };

/** The order the dialog shows them in. */
const FIELDS: Field[] = ['title', 'excerpt', 'content', 'pageItems', 'seoTitle', 'seoDescription'];

const textOf = (field: Field, text: RevisionText) => {
  if (field === 'content') return plainText(text.content);

  if (field !== 'pageItems') return text[field];

  // Each block as its editor shows it: its type and name, then what it holds.
  return blocksOf(text.pageItems)
    .map((block) =>
      [[block.type, block.name].filter(Boolean).join(' · '), block.content].join('\n'),
    )
    .join('\n\n');
};

const KIND = {
  same: '',
  added: 'rounded-sm bg-success/15 text-success-text',
  removed: 'rounded-sm bg-destructive/10 text-destructive line-through',
};

const IMAGE_KIND = {
  same: '',
  added: 'ring-2 ring-success',
  removed: 'opacity-50 ring-2 ring-destructive',
};

const IMAGE_ALT = { same: 'Image', added: 'Image put in', removed: 'Image taken out' };

/** An image in the content, outlined as the words are marked when it was put in or taken out. */
const ImageChange = ({ part }: { part: TextChange }) => {
  const t = useT();

  return (
    <img
      src={readImage(part.value)}
      alt={t(IMAGE_ALT[part.kind])}
      className={cn('my-1 block max-h-48 rounded-md border', IMAGE_KIND[part.kind])}
    />
  );
};

/** One field's words and images, with what this version took out and put in marked. */
const FieldChanges = ({ before, after }: { before: string; after: string }) => (
  <div className="max-h-80 overflow-y-auto rounded-md border bg-muted/40 p-3 text-sm whitespace-pre-wrap">
    {textChanges(before, after).map((part) =>
      part.image ? (
        <ImageChange key={`${part.kind}-${part.at}`} part={part} />
      ) : (
        <span key={`${part.kind}-${part.at}`} className={cn(KIND[part.kind])}>
          {part.value}
        </span>
      ),
    )}
  </div>
);

/**
 * One version: each field it changed, word by word against the version before it (all of the
 * first version's text), and a button that loads it into the editor to save.
 */
export const VersionDialog = ({
  id,
  labels,
  onClose,
  onRestore,
}: {
  id: string;
  labels: Labels;
  onClose: () => void;
  onRestore: (text: RevisionText) => void;
}) => {
  const t = useT();
  const version = useQuery(orpc.revisions.get.queryOptions({ input: { id } }));
  const data = version.data;

  const shown = data
    ? FIELDS.filter(
        (field) =>
          textOf(field, data.revision) !== (data.previous ? textOf(field, data.previous) : ''),
      )
    : [];

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <Dialog.ContentCombined
        title={t('Saved version')}
        description={t('Taken out and put in, against the version before it.')}
        className="max-w-3xl"
      >
        {data ? (
          <div className="flex max-h-96 flex-col gap-4 overflow-y-auto">
            {shown.map((field) => (
              <section key={field} className="flex flex-col gap-1.5">
                <h3 className="text-xs font-medium text-muted-foreground">{t(labels[field])}</h3>
                <FieldChanges
                  before={data.previous ? textOf(field, data.previous) : ''}
                  after={textOf(field, data.revision)}
                />
              </section>
            ))}
          </div>
        ) : (
          <Spinner />
        )}
        <Dialog.Footer>
          <Button type="button" variant="ghost" onClick={onClose}>
            {t('Close')}
          </Button>
          <Button type="button" disabled={!data} onClick={() => data && onRestore(data.revision)}>
            <IconArrowBackUp />
            {t('Restore this version')}
          </Button>
        </Dialog.Footer>
      </Dialog.ContentCombined>
    </Dialog>
  );
};
