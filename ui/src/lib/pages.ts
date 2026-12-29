import { z } from 'zod';
import { valuesOf } from './customFields.ts';
import { MediaSchema, mediaOf, noMedia } from './media.ts';
import { keywordsOf, SeoSchema } from './seo.ts';
import type { Outputs } from './types.ts';

export type Page = Outputs['pages']['get']['page'];

/** A draft stays off the website; a published page shows on it. */
export const PAGE_STATUSES = ['draft', 'published'] as const satisfies readonly Page['status'][];

export type PageDraft = z.output<typeof PageDraftSchema>;

export const emptyPage = (): PageDraft => ({
  name: '',
  slug: '',
  description: '',
  content: '',
  status: 'draft',
  parentId: null,
  coverImage: '',
  seoTitle: '',
  seoDescription: '',
  seoKeywords: '',
  seoImage: null,
  blocks: [],
  custom: {},
  ...noMedia,
});

/** Text stays text; anything else the API holds shows as JSON. */
const textOf = (value: unknown) =>
  typeof value === 'string' ? value : value == null ? '' : JSON.stringify(value, null, 2);

/** A page's blocks as the form holds them, in their order. */
export const blocksOf = (items: Page['pageItems']): PageDraft['blocks'] =>
  items
    .toSorted((a, b) => a.order - b.order)
    .map((item) => ({
      id: item.id,
      type: item.type,
      name: item.name ?? '',
      content: textOf(item.content),
    }));

export const pageDraftOf = (page: Page): PageDraft => ({
  name: page.name,
  slug: page.slug,
  description: page.description,
  content: page.content,
  status: page.status,
  parentId: page.parentId,
  coverImage: page.coverImage,
  seoTitle: page.seoTitle,
  seoDescription: page.seoDescription,
  seoKeywords: page.seoKeywords.join(', '),
  seoImage: page.seoImage,
  blocks: blocksOf(page.pageItems),
  custom: valuesOf(page.customFieldsData),
  ...mediaOf(page),
});

/** What the API takes; blocks are numbered in the order shown, and empty ones left out. */
export const pageFieldsOf = (draft: PageDraft) => ({
  name: draft.name.trim(),
  ...(draft.slug.trim() ? { slug: draft.slug.trim() } : {}),
  description: draft.description,
  content: draft.content,
  status: draft.status,
  parentId: draft.parentId,
  coverImage: draft.coverImage.trim(),
  seoTitle: draft.seoTitle,
  seoDescription: draft.seoDescription,
  seoKeywords: keywordsOf(draft.seoKeywords),
  seoImage: draft.seoImage,
  pageItems: draft.blocks
    .filter((block) => block.type.trim())
    .map((block, order) => ({
      ...(block.id ? { id: block.id } : {}),
      type: block.type.trim(),
      name: block.name,
      content: block.content,
      order,
    })),
  ...mediaOf(draft),
});

/** The parent picker's "no parent", which the form holds as text. */
export const NO_PARENT = 'none';

/** The editor's form values: a draft with its parent as the picker holds it. */
export type PageValues = z.input<typeof PageDraftSchema>;

export const pageValuesOf = (draft: PageDraft): PageValues => ({
  ...draft,
  parentId: draft.parentId ?? NO_PARENT,
});

/** The editor's values as the form holds them. Blocks hold their content as text. */
const PageFields = z.object({
  name: z.string(),
  slug: z.string(),
  description: z.string(),
  content: z.string(),
  status: z.enum(PAGE_STATUSES),
  parentId: z.string(),
  coverImage: z.string(),
  ...SeoSchema,
  blocks: z.array(
    z.object({
      id: z.string().optional(),
      type: z.string(),
      name: z.string(),
      content: z.string(),
    }),
  ),
  custom: z.record(z.string(), z.unknown()),
  ...MediaSchema,
});

/** The editor's form: a page needs a name. */
export const PageDraftSchema = PageFields.extend({
  name: PageFields.shape.name.refine((name) => name.trim().length > 0, 'Give the page a name'),
  parentId: PageFields.shape.parentId.transform((parentId) =>
    parentId === NO_PARENT ? null : parentId,
  ),
});

/** `form` with a kept copy's values in it; those the editor no longer has, or can't read, stay. */
export const withKept = (form: PageValues, kept: Record<string, unknown>): PageValues =>
  PageFields.safeParse({ ...form, ...kept }).data ?? form;
