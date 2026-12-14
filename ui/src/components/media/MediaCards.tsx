import { TextInputField } from '~/components/FormFields.tsx';
import { FormCard } from '~/components/FormPage.tsx';
import { FilesField } from './FileFields.tsx';
import { ImagesField } from './ImageFields.tsx';

/** A post's or a page's gallery and video link. */
export const MediaCard = () => (
  <FormCard title="Media" description="Pictures and a video that go with it.">
    <ImagesField name="images" label="Gallery" />
    <TextInputField
      name="videoUrl"
      label="Video link"
      type="url"
      hint="The address of a video kept on a video site."
    />
  </FormCard>
);

/** A post's or a page's files to download. */
export const FilesCard = () => (
  <FormCard title="Files" description="Files readers download.">
    <FilesField name="attachments" label="Attachments" hideLabel />
  </FormCard>
);
