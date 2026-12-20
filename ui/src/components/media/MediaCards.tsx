import { TextInputField } from '~/components/FormFields.tsx';
import { FormCard } from '~/components/FormPage.tsx';
import { FilesField } from './FileFields.tsx';
import { PdfField } from './PdfField.tsx';

/**
 * A post's or a page's documents shown with it, files to download, a PDF shown page by page,
 * and its video link. Pictures go in the body, as images and galleries; a gallery saved before
 * stays on the record, unedited here.
 */
export const FilesCard = () => (
  <FormCard
    title="Files"
    description="Files readers open or download, and a video that goes with it."
  >
    <TextInputField
      name="videoUrl"
      label="Video link"
      type="url"
      hint="The address of a video kept on a video site."
    />
    <FilesField name="documents" label="Documents" hint="Shown with it, such as a report." />
    <FilesField name="attachments" label="Attachments" hint="Offered as downloads." />
    <PdfField
      name="pdfAttachment"
      label="PDF"
      hint="Websites show each page as an image, so readers need no PDF viewer."
    />
  </FormCard>
);
