import type { Outputs } from './types.ts';

export type Page = Outputs['pages']['get']['page'];

/** A block on a page as the editor holds it: content as text. */
export interface BlockDraft {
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
  parentId: string | null;
  coverImage: string;
  blocks: BlockDraft[];
}

export const emptyPage = (): PageDraft => ({
  name: '',
  slug: '',
  description: '',
  content: '',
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
