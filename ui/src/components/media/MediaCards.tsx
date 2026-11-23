import { IconMovie, IconMusic } from '@tabler/icons-react';
import { TextInputField } from '~/components/FormFields.tsx';
import { FormCard, FormGrid } from '~/components/FormPage.tsx';
import { FileField, FilesField } from './FileFields.tsx';
import { ImagesField } from './ImageFields.tsx';

/** A post's or a page's gallery, video and audio. */
export const MediaCard = () => (
  <FormCard title="Media" description="Images, video and audio that go with it.">
    <ImagesField name="images" label="Gallery" />
    <FormGrid>
      <FileField name="video" label="Video" accept="video/*" icon={IconMovie} />
      <FileField name="audio" label="Audio" accept="audio/*" icon={IconMusic} />
    </FormGrid>
    <TextInputField
      name="videoUrl"
      label="Video link"
      type="url"
      hint="The address of a video kept on a video site."
    />
  </FormCard>
);

/** A post's or a page's files to open or download. */
export const FilesCard = () => (
  <FormCard title="Files" description="Files readers open or download.">
    <FilesField name="documents" label="Documents" hint="Shown with it, such as a report." />
    <FilesField name="attachments" label="Attachments" hint="Offered as downloads." />
  </FormCard>
);
