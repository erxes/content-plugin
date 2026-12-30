import type { Website } from '~/lib/types.ts';
import { SwitchCard } from './SwitchCard.tsx';
import { useSaveNow } from './WebsiteApiSection.tsx';

/** `settings/media`: the media library on or off, saved at once. */
export const MediaSection = ({ website }: { website: Website }) => {
  const { saving, mediaEnabled, save } = useSaveNow(website);

  return (
    <SwitchCard
      title="Media"
      description="The website's library of pictures, videos and documents, to find and reuse."
      label="Media on"
      hint="Off hides Media and “Choose from library” here. Uploads still work, and no file is deleted."
      checked={mediaEnabled}
      saving={saving}
      onChange={(on) => save({ mediaEnabled: on })}
    />
  );
};
