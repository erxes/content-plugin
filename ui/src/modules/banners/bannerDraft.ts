import { z } from 'zod';
import { AttachmentSchema } from '~/lib/files.ts';
import { fromLocalInput, toLocalInput } from '~/lib/localTime.ts';
import type { Outputs } from '~/lib/types.ts';

export type Banner = Outputs['banners']['get'];

export const BANNER_STATUSES = ['draft', 'active', 'paused'] as const;
export const BANNER_KINDS = ['image', 'html'] as const;
export const BANNER_DEVICES = ['desktop', 'mobile'] as const;

/** The editor's form: dates as `DateTimeField` holds them, the weight as typed. */
export const BannerDraftSchema = z
  .object({
    name: z.string().trim().min(1, 'Name the banner'),
    advertiserId: z.string(),
    placementIds: z.array(z.string()),
    kind: z.enum(BANNER_KINDS),
    image: AttachmentSchema.nullable(),
    mobileImage: AttachmentSchema.nullable(),
    html: z.string(),
    link: z
      .string()
      .trim()
      .refine((link) => link === '' || /^https?:\/\//iu.test(link), {
        message: 'Start the link with http:// or https://',
      }),
    altText: z.string(),
    newTab: z.boolean(),
    status: z.enum(BANNER_STATUSES),
    startsAt: z.string(),
    endsAt: z.string(),
    weight: z
      .string()
      .regex(/^\d+$/u, 'A whole number from 1 to 100')
      .transform(Number)
      .refine((weight) => weight >= 1 && weight <= 100, 'A whole number from 1 to 100'),
    categoryIds: z.array(z.string()),
    languages: z.array(z.string()),
    devices: z.array(z.enum(BANNER_DEVICES)),
  })
  .superRefine((draft, ctx) => {
    if (draft.startsAt && draft.endsAt && new Date(draft.endsAt) <= new Date(draft.startsAt)) {
      ctx.addIssue({ code: 'custom', path: ['endsAt'], message: 'End it after it starts' });
    }

    if (draft.status !== 'active') return;

    if (draft.kind === 'image' && !draft.image) {
      ctx.addIssue({
        code: 'custom',
        path: ['image'],
        message: 'Add an image before you turn it on',
      });
    }

    if (draft.kind === 'html' && !draft.html.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['html'],
        message: 'Add the HTML before you turn it on',
      });
    }
  });

export type BannerValues = z.input<typeof BannerDraftSchema>;

export type BannerDraft = z.output<typeof BannerDraftSchema>;

/** Where a new banner's form starts. */
export const emptyBanner = (): BannerValues => ({
  name: '',
  advertiserId: '',
  placementIds: [],
  kind: 'image',
  image: null,
  mobileImage: null,
  html: '',
  link: '',
  altText: '',
  newTab: true,
  status: 'draft',
  startsAt: '',
  endsAt: '',
  weight: '1',
  categoryIds: [],
  languages: [],
  devices: [],
});

/** A saved banner as the form holds it. */
export const bannerValuesOf = (banner: Banner): BannerValues => ({
  name: banner.name,
  advertiserId: banner.advertiserId ?? '',
  placementIds: banner.placementIds,
  kind: banner.kind,
  image: banner.image,
  mobileImage: banner.mobileImage,
  html: banner.html,
  link: banner.link,
  altText: banner.altText,
  newTab: banner.newTab,
  status: banner.status,
  startsAt: toLocalInput(banner.startsAt),
  endsAt: toLocalInput(banner.endsAt),
  weight: String(banner.weight),
  categoryIds: banner.categoryIds,
  languages: banner.languages,
  devices: banner.devices.filter((device) => device === 'desktop' || device === 'mobile'),
});

/** What the API takes from the form. */
export const bannerFieldsOf = (draft: BannerDraft) => ({
  ...draft,
  advertiserId: draft.advertiserId || null,
  startsAt: fromLocalInput(draft.startsAt),
  endsAt: fromLocalInput(draft.endsAt),
});
