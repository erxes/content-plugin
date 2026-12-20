import { contactQueries, contactSearchQueries } from '@erxes/core-contract/client';
import { IconAd2 } from '@tabler/icons-react';
import { ContactRelationInput, Spinner } from 'erxes-ui';
import { useWatch } from 'react-hook-form';
import { CategoryTreeField } from '~/components/CategoryTree.tsx';
import {
  ChoiceField,
  DateTimeField,
  FormField,
  SwitchField,
  TextareaField,
  TextInputField,
} from '~/components/FormFields.tsx';
import { PickField } from '~/components/ListFields.tsx';
import { FormCard, FormColumns, FormGrid, FormPage, PageForm } from '~/components/FormPage.tsx';
import { ImageField } from '~/components/media/ImageFields.tsx';
import { EmptyState } from '~/components/States.tsx';
import { useT } from '~/i18n/i18n.ts';
import { humanize, languageName } from '~/lib/format.ts';
import { useSaveForm } from '~/lib/useSaveForm.ts';
import { websitePath } from '~/lib/website.ts';
import {
  BANNER_DEVICES,
  BANNER_KINDS,
  BANNER_STATUSES,
  BannerDraftSchema,
  type BannerValues,
} from './bannerDraft.ts';
import { BannerPreview } from './BannerPreview.tsx';
import { BannersOff } from './BannersOff.tsx';
import { type BannerForm, useBannerForm } from './useBannerForm.ts';

const choicesOf = (values: readonly string[]) =>
  values.map((value) => ({ value, label: humanize(value) }));

const KIND_LABELS: Record<(typeof BANNER_KINDS)[number], string> = { image: 'Image', html: 'HTML' };

const KIND_CHOICES = BANNER_KINDS.map((value) => ({ value, label: KIND_LABELS[value] }));

/** What the banner shows and where a click goes. */
const CreativeCard = () => {
  const kind = useWatch<BannerValues, 'kind'>({ name: 'kind' });

  return (
    <FormCard title="Creative" description="What the banner shows, and where a click on it goes.">
      <FormGrid>
        <ChoiceField name="kind" label="Kind" choices={KIND_CHOICES} />
        <TextInputField name="link" label="Link" type="url" placeholder="https://" />
      </FormGrid>
      {kind === 'html' ? (
        <TextareaField
          name="html"
          label="HTML"
          text="code"
          rows={8}
          hint="For an ad network's code or a banner made in HTML."
        />
      ) : (
        <>
          <FormGrid>
            <ImageField name="image" label="Image" />
            <ImageField
              name="mobileImage"
              label="Image on phones"
              hint="Left empty, phones show the image."
            />
          </FormGrid>
          <TextInputField
            name="altText"
            label="Alt text"
            hint="What the image says, for screen readers and search engines."
          />
        </>
      )}
      <SwitchField name="newTab" label="Open the link in a new tab" />
    </FormCard>
  );
};

/** Who the banner is for: its pages, languages and devices. Empty is every one. */
const TargetingCard = ({ form }: { form: BannerForm }) => (
  <FormCard
    title="Targeting"
    description="Where the banner shows. Leave a list empty to show it everywhere."
  >
    <FormGrid>
      <PickField
        name="languages"
        label="Languages"
        placeholder="Every language"
        items={(form.website?.languages ?? []).map((code) => ({
          value: code,
          label: languageName(code),
        }))}
      />
      <PickField
        name="devices"
        label="Devices"
        placeholder="Every device"
        items={choicesOf(BANNER_DEVICES)}
      />
    </FormGrid>
    <CategoryTreeField name="categoryIds" websiteId={form.websiteId} />
  </FormCard>
);

const AdvertiserField = () => (
  <FormField
    name="advertiserId"
    label="Advertiser"
    hint="The company the banner is for, from Contacts."
    render={(field) => (
      <ContactRelationInput
        kind="company"
        value={typeof field.value === 'string' && field.value ? [field.value] : []}
        onValueChange={([id = '']) => field.onChange(id)}
        contacts={contactQueries}
        contactSearch={contactSearchQueries}
        multiple={false}
        scope="content-banner-advertiser"
      />
    )}
  />
);

/** The banner's fields in one form, saved by the bar at the bottom, the preview beside them. */
const BannerEditor = ({ form }: { form: BannerForm }) => {
  const saving = useSaveForm({ schema: BannerDraftSchema, defaults: form.saved, save: form.save });

  return (
    <PageForm form={saving.form} onSubmit={saving.onSubmit} saving={saving.saving}>
      <FormColumns aside={<BannerPreview form={form} />}>
        <FormCard title="Banner" description="Its name, status and the placements it fills.">
          <FormGrid>
            <TextInputField name="name" label="Name" required />
            <ChoiceField
              name="status"
              label="Status"
              choices={choicesOf(BANNER_STATUSES)}
              hint="Only an active banner shows, between its dates."
            />
          </FormGrid>
          <PickField
            name="placementIds"
            label="Placements"
            placeholder="Pick placements"
            items={form.placements.map((placement) => ({
              value: placement.id,
              label: `${placement.name} (${placement.code})`,
            }))}
          />
          <FormGrid>
            <TextInputField
              name="weight"
              label="Weight"
              inputMode="numeric"
              hint="Where a placement shows one banner, weight 2 comes up twice as often as 1."
            />
            <AdvertiserField />
          </FormGrid>
        </FormCard>
        <CreativeCard />
        <FormCard title="Schedule" description="Left empty, it shows from now until it is paused.">
          <FormGrid>
            <DateTimeField name="startsAt" label="Starts" />
            <DateTimeField name="endsAt" label="Ends" />
          </FormGrid>
        </FormCard>
        <TargetingCard form={form} />
      </FormColumns>
    </PageForm>
  );
};

/** `banners/detail` and `banners/detail/:bannerId`: one form for a new banner and a saved one. */
export const BannerFormPage = () => {
  const t = useT();
  const form = useBannerForm();
  const ready = !form.loading && !form.notFound;

  return (
    <FormPage
      width="wide"
      icon={IconAd2}
      crumbs={[
        { label: form.website?.name ?? 'Website', to: websitePath(form.websiteId, 'posts') },
        { label: 'Banners', to: websitePath(form.websiteId, 'banners') },
        { label: form.banner?.name ?? (form.loading ? 'Banner' : 'New banner') },
      ]}
    >
      <BannersOff website={form.website}>
        {form.loading && <Spinner className="m-6" />}
        {form.notFound && <EmptyState icon={IconAd2} title={t('This banner was not found')} />}
        {ready && <BannerEditor key={form.banner?.id ?? 'new'} form={form} />}
      </BannersOff>
    </FormPage>
  );
};
