import type { TermKind } from '~/components/TermPicker.tsx';

/** Where a menu entry goes: an address, or one of the website's records. */
export type LinkType = 'url' | TermKind;

export const LINK_TYPES: { value: LinkType; label: string }[] = [
  { value: 'url', label: 'Address' },
  { value: 'page', label: 'Page' },
  { value: 'post', label: 'Post' },
  { value: 'category', label: 'Category' },
  { value: 'tag', label: 'Tag' },
];

/** A link type's name, as `LINK_TYPES` gives it. */
export const linkLabel = (linkType: LinkType) =>
  LINK_TYPES.find((type) => type.value === linkType)?.label ?? linkType;
