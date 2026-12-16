import { IconPhoto } from '@tabler/icons-react';
import { readImage } from 'erxes-ui';
import { useWatch } from 'react-hook-form';
import { useT } from '~/i18n/i18n.ts';
import type { BannerValues } from './bannerDraft.ts';
import type { BannerForm } from './useBannerForm.ts';

/** The image, or an empty frame saying what is missing. */
const Picture = ({ url, alt, label }: { url?: string; alt: string; label: string }) => {
  const t = useT();

  if (url) {
    return (
      <img src={readImage(url)} alt={alt} className="w-full rounded-md border object-contain" />
    );
  }

  return (
    <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-md border border-dashed text-sm text-muted-foreground">
      <IconPhoto />
      {t(label)}
    </div>
  );
};

/**
 * The banner as the website will show it, as the form stands: its image (and the phone one),
 * or its HTML in a sandboxed frame that runs no scripts.
 */
export const BannerPreview = ({ form }: { form: BannerForm }) => {
  const t = useT();
  const values = useWatch<BannerValues>();

  const placements = form.placements.filter((placement) =>
    values.placementIds?.includes(placement.id),
  );

  return (
    <section className="flex flex-col gap-3 rounded-lg border bg-background p-4">
      <h2 className="text-base font-semibold">{t('Preview')}</h2>
      {values.kind === 'html' &&
        (values.html ? (
          <iframe
            title={t('Preview')}
            sandbox=""
            srcDoc={values.html}
            className="h-60 w-full rounded-md border bg-white"
          />
        ) : (
          <Picture alt="" label="No HTML yet" />
        ))}
      {values.kind !== 'html' && (
        <>
          <Picture url={values.image?.url} alt={values.altText ?? ''} label="No image yet" />
          {values.mobileImage && (
            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">{t('On phones')}</span>
              <div className="w-1/2">
                <Picture url={values.mobileImage.url} alt={values.altText ?? ''} label="" />
              </div>
            </div>
          )}
        </>
      )}
      <dl className="grid grid-cols-3 gap-x-2 gap-y-1 text-xs">
        <dt className="text-muted-foreground">{t('Links to')}</dt>
        <dd className="col-span-2 truncate">{values.link || t('Nowhere')}</dd>
        <dt className="text-muted-foreground">{t('Placements')}</dt>
        <dd className="col-span-2">
          {placements.length
            ? placements
                .map((placement) =>
                  placement.width && placement.height
                    ? `${placement.name} (${placement.width} × ${placement.height})`
                    : placement.name,
                )
                .join(', ')
            : t('None yet')}
        </dd>
      </dl>
    </section>
  );
};
