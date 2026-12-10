/** Fixed value sets: the schema's checks and the procedures' zod enums read the same arrays. */

export const POST_STATUSES = ['draft', 'published', 'scheduled', 'archived'] as const;

export type PostStatus = (typeof POST_STATUSES)[number];

/** Who wrote a post: a team member, a signed-in customer, or the website's server through its portal's token. */
export const AUTHOR_KINDS = ['member', 'customer', 'website'] as const;

export const REACTIONS = ['like', 'love', 'angry', 'sad', 'happy', 'haha', 'wow'] as const;

export type Reaction = (typeof REACTIONS)[number];

export const CATEGORY_STATUSES = ['active', 'inactive'] as const;

/** A draft page stays off the website and its files stay private. */
export const PAGE_STATUSES = ['draft', 'published'] as const;

/** Which post column a website's post addresses use: `/posts/<id>`, `/posts/<number>` or `/posts/<slug>`. */
export const POST_URL_FIELDS = ['id', 'number', 'slug'] as const;

export type PostUrlField = (typeof POST_URL_FIELDS)[number];

/** Where a website's watermark sits on a post's images. */
export const WATERMARK_POSITIONS = [
  'top-left',
  'top-right',
  'center',
  'bottom-left',
  'bottom-right',
] as const;

/** `open`: every member with content access; `assigned`: only the members listed, and owners. */
export const ACCESS_POLICIES = ['open', 'assigned'] as const;

export const MENU_LINK_TYPES = ['url', 'page', 'post', 'category', 'tag'] as const;

export type MenuLinkType = (typeof MENU_LINK_TYPES)[number];

/** What a translation belongs to. */
export const TRANSLATABLE = ['post', 'category', 'tag', 'page', 'menu'] as const;

export type Translatable = (typeof TRANSLATABLE)[number];

/** What a member holds while editing it, so others see who has it and don't overwrite it. */
export const LOCKABLE = ['post', 'page'] as const;

export type Lockable = (typeof LOCKABLE)[number];

/** The built-in post types a field group can attach to, besides a website's own types. */
export const SYSTEM_POST_TYPES = ['post', 'page', 'category'] as const;

export const FIELD_TYPES = [
  'text',
  'textarea',
  'number',
  'date',
  'boolean',
  'select',
  'multiselect',
  'radio',
  'checkbox',
  'email',
  'url',
  'color',
  'file',
  'image',
  'richtext',
  /** Rows of cells, the first the header: `string[][]`. */
  'spreadsheet',
  /** Core product ids: `string[]`; websites read the products at `/portal/v1/products`. */
  'products',
] as const;

export type FieldType = (typeof FIELD_TYPES)[number];

/** What the website's portal may do through the website API: read, or also add content. */
export const PORTAL_ACCESS = ['read', 'write'] as const;
