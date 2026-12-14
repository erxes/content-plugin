import { messageOf } from '@erxes/core-contract/client';
import { IconFileTypePdf, IconReplace } from '@tabler/icons-react';
import { Button, readImage, Spinner, useToast } from 'erxes-ui';
import { useRef, useState } from 'react';
import { FormField } from '~/components/FormFields.tsx';
import { useT } from '~/i18n/i18n.ts';
import { accepts } from '~/lib/files.ts';
import { onePdf, pageImagesOf, type PdfAttachment, PdfProblem } from '~/lib/pdf.ts';
import { storeFiles } from '~/lib/upload.ts';
import { DropZone } from './DropZone.tsx';
import { FileRow, RemoveButton } from './FileFields.tsx';

const PDF = 'application/pdf,.pdf';

/** How many page images the field previews; the website shows them all. */
const PREVIEWS = 12;

/** What the field is doing with a chosen PDF: English source text and its numbers. */
interface Step {
  text: string;
  done: number;
  total: number;
}

/**
 * Takes a chosen or dropped PDF, draws each page as an image in the browser, uploads the PDF and
 * the images to core, and only then hands the whole over, so the form never holds half a PDF.
 */
const usePdfAttach = (onChange: (value: PdfAttachment) => void) => {
  const t = useT();
  const { toast } = useToast();
  const [step, setStep] = useState<Step | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const refuse = (name: string, description: string) =>
    toast({
      title: t('{{name}} cannot go here', { name }),
      description,
      variant: 'destructive',
    });

  const attachPdf = async (file: File) => {
    setStep({ text: 'Reading the PDF…', done: 0, total: 0 });

    try {
      const images = await pageImagesOf(file, (done, total) =>
        setStep({ text: 'Drawing page {{done}} of {{total}}…', done, total }),
      );

      const total = images.length + 1;

      setStep({ text: 'Uploading {{done}} of {{total}}…', done: 0, total });

      const uploaded = () =>
        setStep((now) => (now ? { ...now, done: Math.min(now.done + 1, now.total) } : now));

      const [pdf] = await storeFiles([file], uploaded);
      const pages = await storeFiles(images, uploaded);

      if (pdf) onChange({ pdf, pages });
    } catch (error) {
      refuse(
        file.name,
        error instanceof PdfProblem ? t(error.message, error.values) : messageOf(error),
      );
    } finally {
      setStep(null);
    }
  };

  const attach = (files: FileList | null) => {
    const [file] = Array.from(files ?? []);

    if (!file) return;

    if (!accepts(file, PDF)) {
      refuse(file.name, t('Choose a PDF.'));

      return;
    }

    void attachPdf(file);
  };

  return {
    step,
    attacher: {
      attach,
      uploading: step !== null,
      choose: () => input.current?.click(),
      input: (
        <input
          ref={input}
          type="file"
          className="hidden"
          accept={PDF}
          onChange={(event) => {
            attach(event.target.files);
            // The same file can be chosen again after it was removed.
            event.target.value = '';
          }}
        />
      ),
    },
  };
};

const Working = ({ step }: { step: Step }) => {
  const t = useT();

  return (
    <output className="flex h-24 w-full items-center justify-center gap-2 rounded-md border border-dashed text-sm text-muted-foreground">
      <Spinner size="sm" />
      {t(step.text, { done: step.done, total: step.total })}
    </output>
  );
};

/** The first page images, small, as the website shows them in full. */
const PagePreviews = ({ pages }: { pages: PdfAttachment['pages'] }) => {
  const t = useT();
  const more = pages.length - PREVIEWS;

  return (
    <div className="space-y-2">
      <ol className="grid grid-cols-4 gap-2 sm:grid-cols-6">
        {pages.slice(0, PREVIEWS).map((page, at) => (
          <li key={page.url}>
            <img
              src={readImage(page.url)}
              alt={t('Page {{page}}', { page: at + 1 })}
              loading="lazy"
              className="w-full rounded-sm border bg-muted"
            />
          </li>
        ))}
      </ol>
      <p className="text-xs text-muted-foreground">
        {more > 0
          ? t('Pages on the website: {{pages}}, {{more}} more not shown here', {
              pages: pages.length,
              more,
            })
          : t('Pages on the website: {{pages}}', { pages: pages.length })}
      </p>
    </div>
  );
};

/**
 * One PDF and an image of each of its pages, which websites show in place of a PDF viewer.
 * Remove only clears the field: the stored files stay in core, so Discard brings them back.
 */
const PdfPicker = ({
  label,
  value,
  onChange,
}: {
  label: string;
  value: PdfAttachment | null;
  onChange: (value: PdfAttachment | null) => void;
}) => {
  const t = useT();
  const { step, attacher } = usePdfAttach(onChange);

  const body = () => {
    if (step) return <Working step={step} />;

    if (!value) return <DropZone attacher={attacher} icon={IconFileTypePdf} label="Upload a PDF" />;

    return (
      <>
        <ul>
          <FileRow
            file={value.pdf}
            actions={
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t('Replace {{name}}', { name: value.pdf.name || t('File') })}
                  onClick={attacher.choose}
                >
                  <IconReplace />
                </Button>
                <RemoveButton file={value.pdf} onClick={() => onChange(null)} />
              </>
            }
          />
        </ul>
        <PagePreviews pages={value.pages} />
      </>
    );
  };

  return (
    <fieldset aria-label={t(label)} className="space-y-2">
      {attacher.input}
      {body()}
    </fieldset>
  );
};

/** A post's or a page's PDF, shown on websites page by page. */
export const PdfField = (props: { name: string; label: string; hint?: string }) => (
  <FormField
    {...props}
    render={(field) => (
      <PdfPicker label={props.label} value={onePdf(field.value)} onChange={field.onChange} />
    )}
  />
);
