import { z } from 'zod';
import { AttachmentSchema } from '~/lib/files.ts';
import { REACTIONS } from '~/lib/posts.ts';
import type { Website } from '~/lib/types.ts';

const POST_STATUSES = [
  'draft',
  'published',
  'scheduled',
  'archived',
] as const satisfies readonly Website['defaultPostStatus'][];

const POST_URL_FIELDS = [
  'id',
  'slug',
  'number',
] as const satisfies readonly Website['postUrlField'][];

/** A company's website, or a newsroom with the review step, banners and full reports. */
export const WEBSITE_KINDS = ['site', 'news'] as const satisfies readonly Website['kind'][];

const POST_LIST_PAGING = [
  'scroll',
  'pages',
] as const satisfies readonly Website['postListPaging'][];

/** Posts on a page of the post list. */
export const POST_LIST_SIZES = ['10', '20', '30', '50', '100'] as const;

const ACCESS_POLICIES = ['open', 'assigned'] as const satisfies readonly Website['accessPolicy'][];

type Watermark = NonNullable<Website['watermark']>;

export const WATERMARK_POSITIONS = [
  'bottom-right',
  'bottom-left',
  'top-right',
  'top-left',
  'center',
] as const satisfies readonly Watermark['position'][];

/** The logo's width, as a percent of each image's width. */
export const WATERMARK_SIZES = ['10', '15', '20', '25', '30'] as const;

export const WATERMARK_OPACITIES = ['25', '50', '75', '100'] as const;

/** The website's watermark as the form edits it; off keeps the last choices. */
const watermarkOf = ({ watermark }: Website) => ({
  watermarkOn: watermark !== null,
  watermarkLogo: watermark?.logo ?? null,
  watermarkPosition: watermark?.position ?? 'bottom-right',
  watermarkSize: WATERMARK_SIZES.find((size) => size === String(watermark?.size)) ?? '15',
  watermarkOpacity:
    WATERMARK_OPACITIES.find((opacity) => opacity === String(watermark?.opacity)) ?? '75',
});

/** The default language first, then the others, each once. */
export const withDefault = (language: string, languages: string[]) => [
  ...new Set([language, ...languages]),
];

/** The settings page's form; the API checks the same limits. */
export const WebsiteSettings = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(500, 'Too long'),
    kind: z.enum(WEBSITE_KINDS),
    description: z.string().max(5000, 'Too long'),
    domain: z.string().trim().max(500, 'Too long'),
    publicUrl: z.string().trim().max(2000, 'Too long'),
    previewUrl: z.string().trim().max(2000, 'Too long'),
    metaTitle: z.string().max(500, 'Too long'),
    shortTitle: z.string().trim().max(100, 'Too long'),
    metaDescription: z.string().max(5000, 'Too long'),
    metaKeywords: z
      .array(z.string().trim().min(1).max(200, 'Too long'))
      .max(100, 'Too many keywords'),
    metaImage: AttachmentSchema.nullable(),
    siteLogo: AttachmentSchema.nullable(),
    favicon: AttachmentSchema.nullable(),
    defaultPostStatus: z.enum(POST_STATUSES),
    allowComments: z.boolean(),
    commentApproval: z.boolean(),
    guestComments: z.boolean(),
    spellCheck: z.boolean(),
    postListPaging: z.enum(POST_LIST_PAGING),
    postListPerPage: z.enum(POST_LIST_SIZES),
    postDateline: z.string().trim().max(500, 'Too long'),
    postReactions: z.array(z.enum(REACTIONS)),
    postUrlField: z.enum(POST_URL_FIELDS),
    postUrlPrefix: z.string().trim().max(200, 'Too long'),
    // A box never typed in has no value yet: like an empty one, it leaves the language its code.
    languagePaths: z
      .record(
        z.string(),
        z
          .string()
          .trim()
          .max(20, 'Too long')
          .regex(/^[\w-]*$/u, 'Use letters, digits, - or _')
          .optional(),
      )
      .transform((paths) =>
        Object.fromEntries(
          Object.entries(paths).flatMap(([code, path]) => (path ? [[code, path]] : [])),
        ),
      ),
    categoryUrl: z
      .string()
      .trim()
      .max(500, 'Too long')
      .regex(/^\//u, 'Start it with /')
      .regex(/\{(?:id|slug)\}/u, 'Put {id} or {slug} where the category goes'),
    language: z.string().min(1, 'Pick a language'),
    languages: z.array(z.string()).max(50, 'Too many languages'),
    accessPolicy: z.enum(ACCESS_POLICIES),
    memberIds: z.array(z.string()),
    watermarkOn: z.boolean(),
    watermarkLogo: AttachmentSchema.nullable(),
    watermarkPosition: z.enum(WATERMARK_POSITIONS),
    watermarkSize: z.enum(WATERMARK_SIZES),
    watermarkOpacity: z.enum(WATERMARK_OPACITIES),
  })
  .superRefine(({ watermarkOn, watermarkLogo }, context) => {
    if (!watermarkOn) return;

    if (!watermarkLogo) {
      context.addIssue({ code: 'custom', path: ['watermarkLogo'], message: 'Upload a logo' });
    } else if (watermarkLogo.type !== 'image/png') {
      context.addIssue({
        code: 'custom',
        path: ['watermarkLogo'],
        message: 'The logo must be a PNG',
      });
    }
  })
  .transform(
    ({
      watermarkOn,
      watermarkLogo,
      watermarkPosition,
      watermarkSize,
      watermarkOpacity,
      ...values
    }) => ({
      ...values,
      postListPerPage: Number(values.postListPerPage),
      languages: withDefault(values.language, values.languages),
      watermark:
        watermarkOn && watermarkLogo
          ? {
              logo: watermarkLogo,
              position: watermarkPosition,
              size: Number(watermarkSize),
              opacity: Number(watermarkOpacity),
            }
          : null,
    }),
  );

export type WebsiteSettingsValues = z.input<typeof WebsiteSettings>;

/** The saved settings, as the form starts. */
export const settingsOf = (website: Website): WebsiteSettingsValues => ({
  name: website.name,
  kind: website.kind,
  description: website.description,
  domain: website.domain,
  publicUrl: website.publicUrl,
  previewUrl: website.previewUrl,
  metaTitle: website.metaTitle,
  shortTitle: website.shortTitle,
  metaDescription: website.metaDescription,
  metaKeywords: website.metaKeywords,
  metaImage: website.metaImage,
  siteLogo: website.siteLogo,
  favicon: website.favicon,
  defaultPostStatus: website.defaultPostStatus,
  allowComments: website.allowComments,
  commentApproval: website.commentApproval,
  guestComments: website.guestComments,
  spellCheck: website.spellCheck,
  postListPaging: website.postListPaging,
  postListPerPage: POST_LIST_SIZES.find((size) => size === String(website.postListPerPage)) ?? '30',
  postDateline: website.postDateline,
  postReactions: website.postReactions,
  postUrlField: website.postUrlField,
  postUrlPrefix: website.postUrlPrefix,
  languagePaths: website.languagePaths,
  categoryUrl: website.categoryUrl,
  language: website.language,
  languages: website.languages,
  accessPolicy: website.accessPolicy,
  memberIds: website.memberIds,
  ...watermarkOf(website),
});
