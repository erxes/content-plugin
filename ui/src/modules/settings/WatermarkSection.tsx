import { useFormContext, useWatch } from 'react-hook-form';
import { ChoiceField, SwitchField } from '~/components/FormFields.tsx';
import { FormCard, FormGrid } from '~/components/FormPage.tsx';
import { ImageField } from '~/components/media/ImageFields.tsx';
import { WatermarkPreview } from './WatermarkPreview.tsx';
import {
  WATERMARK_OPACITIES,
  WATERMARK_POSITIONS,
  WATERMARK_SIZES,
  type WebsiteSettingsValues,
} from './websiteSettings.ts';

const POSITION_LABELS = {
  'bottom-right': 'Bottom right',
  'bottom-left': 'Bottom left',
  'top-right': 'Top right',
  'top-left': 'Top left',
  center: 'Center',
} as const;

const POSITIONS = WATERMARK_POSITIONS.map((value) => ({ value, label: POSITION_LABELS[value] }));
const SIZES = WATERMARK_SIZES.map((value) => ({ value, label: `${value}%` }));
const OPACITIES = WATERMARK_OPACITIES.map((value) => ({ value, label: `${value}%` }));

/** The logo the website shows on the images of posts published while it is on, previewed. */
export const WatermarkSection = () => {
  const { control } = useFormContext<WebsiteSettingsValues>();
  const on = useWatch({ control, name: 'watermarkOn' });

  return (
    <FormCard
      title="Watermark"
      description="A logo on the thumbnail, gallery and images of posts published from now on. Only the website shows it: the editor keeps the originals."
    >
      <SwitchField
        name="watermarkOn"
        label="Watermark post images"
        hint="Posts published before it is turned on keep their images as they are."
      />
      {on && (
        <>
          <FormGrid>
            <ImageField
              name="watermarkLogo"
              label="Logo"
              hint="A PNG with a transparent background."
            />
          </FormGrid>
          <FormGrid columns={3}>
            <ChoiceField name="watermarkPosition" label="Position" choices={POSITIONS} />
            <ChoiceField
              name="watermarkSize"
              label="Width"
              hint="A share of each image's width."
              choices={SIZES}
            />
            <ChoiceField name="watermarkOpacity" label="Opacity" choices={OPACITIES} />
          </FormGrid>
          <WatermarkPreview />
        </>
      )}
    </FormCard>
  );
};
