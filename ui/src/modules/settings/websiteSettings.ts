import { z } from 'zod';
import { AttachmentSchema } from '~/lib/files.ts';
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

const ACCESS_POLICIES = ['open', 'assigned'] as const satisfies readonly Website['accessPolicy'][];

const PORTAL_ACCESS = ['read', 'write'] as const satisfies readonly Website['portalAccess'][];

/** The default language first, then the others, each once. */
export const withDefault = (language: string, languages: string[]) => [
  ...new Set([language, ...languages]),
];

/** The settings page's form; the API checks the same limits. */
export const WebsiteSettings = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(500, 'Too long'),
    description: z.string().max(5000, 'Too long'),
    domain: z.string().trim().max(500, 'Too long'),
    publicUrl: z.string().trim().max(2000, 'Too long'),
    metaTitle: z.string().max(500, 'Too long'),
    metaDescription: z.string().max(5000, 'Too long'),
    metaImage: AttachmentSchema.nullable(),
    siteLogo: AttachmentSchema.nullable(),
    favicon: AttachmentSchema.nullable(),
    defaultPostStatus: z.enum(POST_STATUSES),
    allowComments: z.boolean(),
    postUrlField: z.enum(POST_URL_FIELDS),
    postUrlPrefix: z.string().trim().max(200, 'Too long'),
    language: z.string().min(1, 'Pick a language'),
    languages: z.array(z.string()).max(50, 'Too many languages'),
    accessPolicy: z.enum(ACCESS_POLICIES),
    memberIds: z.array(z.string()),
    portalAccess: z.enum(PORTAL_ACCESS),
  })
  .transform((values) => ({
    ...values,
    languages: withDefault(values.language, values.languages),
  }));

export type WebsiteSettingsValues = z.input<typeof WebsiteSettings>;

/** The saved settings, as the form starts. */
export const settingsOf = (website: Website): WebsiteSettingsValues => ({
  name: website.name,
  description: website.description,
  domain: website.domain,
  publicUrl: website.publicUrl,
  metaTitle: website.metaTitle,
  metaDescription: website.metaDescription,
  metaImage: website.metaImage,
  siteLogo: website.siteLogo,
  favicon: website.favicon,
  defaultPostStatus: website.defaultPostStatus,
  allowComments: website.allowComments,
  postUrlField: website.postUrlField,
  postUrlPrefix: website.postUrlPrefix,
  language: website.language,
  languages: website.languages,
  accessPolicy: website.accessPolicy,
  memberIds: website.memberIds,
  portalAccess: website.portalAccess,
});
