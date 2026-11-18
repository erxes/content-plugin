import { z } from 'zod';
import type { Outputs } from './types.ts';

export type Page = Outputs['pages']['get']['page'];

/** A draft stays off the website; a published page shows on it. */
export const PAGE_STATUSES = ['draft', 'published'] as const satisfies readonly Page['status'][];

/** A block on a page as the editor holds it: content as text. */
interface BlockDraft {
  id?: string;
  type: string;
  name: string;
  content: string;
}

export interface PageDraft {
  name: string;
  slug: string;
  description: string;
  content: string;
  status: Page['status'];
  parentId: string | null;
  coverImage: string;
  blocks: BlockDraft[];
}

export const emptyPage = (): PageDraft => ({
  name: '',
  slug: '',
  description: '',
  content: '',
  status: 'draft',
  parentId: null,
  coverImage: '',
  blocks: [],
});

/** Text stays text; anything else the API holds shows as JSON. */
const textOf = (value: unknown) =>
  typeof value === 'string' ? value : value == null ? '' : JSON.stringify(value, null, 2);

export const pageDraftOf = (page: Page): PageDraft => ({
  name: page.name,
  slug: page.slug,
  description: page.description,
  content: page.content,
  status: page.status,
  parentId: page.parentId,
  coverImage: page.coverImage,
  blocks: page.pageItems
    .toSorted((a, b) => a.order - b.order)
    .map((item) => ({
      id: item.id,
      type: item.type,
      name: item.name ?? '',
      content: textOf(item.content),
    })),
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
  pageItems: draft.blocks
    .filter((block) => block.type.trim())
    .map((block, order) => ({
      ...(block.id ? { id: block.id } : {}),
      type: block.type.trim(),
      name: block.name,
      content: block.content,
      order,
    })),
});

/** The parent picker's "no parent", which the form holds as text. */
export const NO_PARENT = 'none';

/** The editor's form values: a draft with its parent as the picker holds it. */
export type PageValues = Omit<PageDraft, 'parentId'> & { parentId: string };

export const pageValuesOf = (draft: PageDraft): PageValues => ({
  ...draft,
  parentId: draft.parentId ?? NO_PARENT,
});

/** The editor's form: a page needs a name. */
export const PageDraftSchema: z.ZodType<PageDraft, PageValues> = z.object({
  name: z.string().refine((name) => name.trim().length > 0, 'Give the page a name'),
  slug: z.string(),
  description: z.string(),
  content: z.string(),
  status: z.enum(PAGE_STATUSES),
  parentId: z.string().transform((parentId) => (parentId === NO_PARENT ? null : parentId)),
  coverImage: z.string(),
  blocks: z.array(
    z.object({
      id: z.string().optional(),
      type: z.string(),
      name: z.string(),
      content: z.string(),
    }),
  ),
});
