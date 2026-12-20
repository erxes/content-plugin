import type { PDFDocumentProxy } from 'pdfjs-dist';
import { z } from 'zod';
import { AttachmentSchema } from './files.ts';

/** The most pages a PDF may have, as the API's `PDF_PAGES_MAX`. */
const PDF_PAGES_MAX = 100;

/** How wide each page image is drawn, in pixels: sharp on a wide screen, small to download. */
const PAGE_WIDTH = 1600;

/** A PDF and the image of each page, as posts and pages keep it. */
export const PdfAttachmentSchema = z.object({
  pdf: AttachmentSchema,
  pages: z.array(AttachmentSchema),
});

export type PdfAttachment = z.infer<typeof PdfAttachmentSchema>;

/** A form value as a PDF with its pages, or none. */
export const onePdf = (value: unknown): PdfAttachment | null => {
  const parsed = PdfAttachmentSchema.safeParse(value);

  return parsed.success ? parsed.data : null;
};

/** Why a PDF can't be attached; `message` is English source text, `values` fill it in. */
export class PdfProblem extends Error {
  values: Record<string, string | number>;

  constructor(message: string, values: Record<string, string | number> = {}) {
    super(message);
    this.values = values;
  }
}

/** Each page's image file name, `report-page-001.webp`, so they sort in page order. */
const pageName = (pdfName: string, page: number, type: string) => {
  const base = pdfName.replace(/\.pdf$/iu, '').trim() || 'pdf';
  const extension = type.split('/')[1] ?? 'png';

  return `${base}-page-${String(page).padStart(3, '0')}.${extension}`;
};

const unreadable = () => new PdfProblem('This PDF could not be read');

const loadPdfJs = async () => {
  const pdfjs = await import('pdfjs-dist');

  // The bundler copies the worker next to the plugin's chunks; pdf.js loads a worker from
  // another origin than web's through a module it makes, and the plugin's address allows that.
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url,
  ).href;

  return pdfjs;
};

const blobOf = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) => {
    // WebP where the browser writes it; the blob's type says what it wrote.
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(unreadable())), 'image/webp', 0.9);
  });

const drawPage = async (pdf: PDFDocumentProxy, number: number, pdfName: string) => {
  const page = await pdf.getPage(number);
  const viewport = page.getViewport({ scale: PAGE_WIDTH / page.getViewport({ scale: 1 }).width });
  const canvas = document.createElement('canvas');

  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  await page.render({ canvas, viewport }).promise;

  const blob = await blobOf(canvas);

  page.cleanup();

  return new File([blob], pageName(pdfName, number, blob.type), { type: blob.type });
};

/**
 * Draws each page of a PDF as an image, in order, so websites can show it without a PDF viewer.
 * `onPage(done, total)` follows the progress. A PDF of more than `PDF_PAGES_MAX` pages is
 * refused before any page is drawn.
 */
export const pageImagesOf = async (
  file: File,
  onPage: (done: number, total: number) => void,
): Promise<File[]> => {
  const pdfjs = await loadPdfJs();
  const loading = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });

  try {
    const pdf = await loading.promise.catch(() => {
      throw unreadable();
    });

    if (pdf.numPages > PDF_PAGES_MAX) {
      throw new PdfProblem('This PDF has {{pages}} pages; up to {{max}} can be shown', {
        pages: pdf.numPages,
        max: PDF_PAGES_MAX,
      });
    }

    // One page at a time, so a long PDF never holds every canvas at once.
    const drawFrom = async (number: number, drawn: File[]): Promise<File[]> => {
      if (number > pdf.numPages) return drawn;

      const image = await drawPage(pdf, number, file.name);

      onPage(number, pdf.numPages);

      return drawFrom(number + 1, [...drawn, image]);
    };

    return await drawFrom(1, []);
  } finally {
    await loading.destroy();
  }
};
