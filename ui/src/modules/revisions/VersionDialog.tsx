import { IconArrowBackUp } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Button, cn, Dialog, Spinner } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';
import type { Outputs } from '~/lib/types.ts';
import { plainText, textChanges } from '~/lib/revisions.ts';
import { orpc } from '~/orpc.ts';

type Version = Outputs['revisions']['get'];

type Field = Outputs['revisions']['list'][number]['changed'][number];

export type RevisionText = Version['previous'] & {};

/** Each kept field as the history names it, in the order it shows them. */
export const FIELD_LABELS: Record<Field, string> = {
  title: 'Title',
  excerpt: 'Excerpt',
  content: 'Content',
  seoTitle: 'SEO title',
  seoDescription: 'SEO description',
};

const FIELDS = Object.keys(FIELD_LABELS).filter((field): field is Field => field in FIELD_LABELS);

const textOf = (field: Field, text: RevisionText) =>
  field === 'content' ? plainText(text[field]) : text[field];

const KIND = {
  same: '',
  added: 'rounded-sm bg-success/15 text-success-text',
  removed: 'rounded-sm bg-destructive/10 text-destructive line-through',
};

/** One field's words, with what this version took out and put in marked. */
const FieldChanges = ({ before, after }: { before: string; after: string }) => (
  <p className="max-h-80 overflow-y-auto rounded-md border bg-muted/40 p-3 text-sm whitespace-pre-wrap">
    {textChanges(before, after).map((part) => (
      <span key={`${part.kind}-${part.at}`} className={cn(KIND[part.kind])}>
        {part.value}
      </span>
    ))}
  </p>
);

/**
 * One version: each field it changed, word by word against the version before it (all of the
 * first version's text), and a button that loads it into the editor to save.
 */
export const VersionDialog = ({
  id,
  isDefault,
  onClose,
  onRestore,
}: {
  id: string;
  isDefault: boolean;
  onClose: () => void;
  onRestore: (text: RevisionText) => void;
}) => {
  const t = useT();
  const version = useQuery(orpc.revisions.get.queryOptions({ input: { id } }));
  const data = version.data;

  const shown = data
    ? FIELDS.filter((field) =>
        data.previous ? data.previous[field] !== data.revision[field] : data.revision[field] !== '',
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
                <h3 className="text-xs font-medium text-muted-foreground">
                  {t(FIELD_LABELS[field])}
                </h3>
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
          <Button
            type="button"
            disabled={!data}
            onClick={() =>
              data &&
              onRestore({
                title: data.revision.title,
                content: data.revision.content,
                excerpt: data.revision.excerpt,
                seoTitle: isDefault ? data.revision.seoTitle : '',
                seoDescription: isDefault ? data.revision.seoDescription : '',
              })
            }
          >
            <IconArrowBackUp />
            {t('Restore this version')}
          </Button>
        </Dialog.Footer>
      </Dialog.ContentCombined>
    </Dialog>
  );
};
