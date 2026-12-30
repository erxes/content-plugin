/** Fixed value sets: the schema's checks and the procedures' zod enums read the same arrays. */

export const POST_STATUSES = ['draft', 'published', 'scheduled', 'archived'] as const;

/** How the post list loads: more as the member scrolls, or a page at a time with page buttons. */
export const POST_LIST_PAGING = ['scroll', 'pages'] as const;

/**
 * What a website is for: `site`, a company's website (posts, pages, menus), or `news`, a newsroom,
 * which adds the review step, banners, the watermark, the dateline and the full reports.
 */
export const WEBSITE_KINDS = ['site', 'news'] as const;

export type PostStatus = (typeof POST_STATUSES)[number];

/**
 * Where a post is in the newsroom, as `content_posts.stage` works it out: a draft its writer has
 * not sent yet (`new`), sent to an editor, accepted by one, any other draft (`unpublished`: sent
 * back, its review taken back, or taken down), then its status, and `deleted` in the Trash.
 */
export const POST_STAGES = [
  'new',
  'sent',
  'accepted',
  'unpublished',
  'scheduled',
  'published',
  'archived',
  'deleted',
] as const;

export type PostStage = (typeof POST_STAGES)[number];

/**
 * What happened to a post, in a writer's history and the reports' figures: written, its status
 * moved (back to draft is `unpublished`), moved to the Trash and back, deleted forever, its
 * address changed, or its review asked for, taken back, accepted or sent back by an editor.
 */
export const POST_EVENT_KINDS = [
  'created',
  'published',
  'unpublished',
  'scheduled',
  'archived',
  'trashed',
  'restored',
  'deleted',
  'slug_changed',
  'review_requested',
  'review_withdrawn',
  'review_accepted',
  'sent_back',
] as const;

export type PostEventKind = (typeof POST_EVENT_KINDS)[number];

/**
 * What the activity log says happened: a post's kinds, which pages, categories and the rest share
 * where they apply, a field changed, a language's text saved, a language the website gained or
 * lost, a post sent to its subscribers, a comment approved or marked as
 * spam, and files downloaded as a ZIP.
 */
export const ACTIVITY_ACTIONS = [
  ...POST_EVENT_KINDS,
  'changed',
  'translated',
  'language_added',
  'language_removed',
  'notified',
  'approved',
  'marked_spam',
  'downloaded',
] as const;

export type ActivityAction = (typeof ACTIVITY_ACTIONS)[number];

/** What the activity log's entries are about; a `member` is one of the team, by user id. */
export const ACTIVITY_OBJECTS = [
  'post',
  'page',
  'category',
  'tag',
  'menu',
  'menuList',
  'website',
  'banner',
  'bannerPlacement',
  'postType',
  'fieldGroup',
  'spellingWord',
  'redirect',
  'comment',
  'file',
  'fileFolder',
  'role',
  'member',
] as const;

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

/** What has an address of its own, whose old ones still find it (`content_former_slugs`). */
export const ADDRESSED = ['post', 'category', 'tag', 'page'] as const;

export type Addressed = (typeof ADDRESSED)[number];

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
  /** A moment as an ISO timestamp in UTC: `2026-12-23T06:30:00.000Z`. */
  'datetime',
  /** Two days, the first and the last: `{ from: 'yyyy-MM-dd', to: 'yyyy-MM-dd' }`. */
  'daterange',
  'boolean',
  'select',
  'multiselect',
  'radio',
  'checkbox',
  'email',
  /** Digits after a +, with the country code: `+97699112233`. */
  'phone',
  'url',
  'color',
  'file',
  'image',
  /** Images in their order, each as `image` stores one. */
  'gallery',
  'richtext',
  /** Rows of cells, the first the header: `string[][]`. */
  'spreadsheet',
  /** Core product ids: `string[]`; websites read the products at `/portal/v1/products`. */
  'products',
  /** Posts on the website, by id and in order: `string[]`. */
  'posts',
  /** Pages on the website, by id and in order: `string[]`. */
  'pages',
  /** Rows of the field's own `fields`, in order: each `{ [field id]: value }`. */
  'repeater',
] as const;

export type FieldType = (typeof FIELD_TYPES)[number];

/**
 * What a field group's rule looks at, as in WordPress's ACF: the record's post type (`post`,
 * `page`, `category` or a post type's id), a category the post is filed under, the page itself or
 * its parent page, the category itself or its parent category. No rule names one post: a news
 * site has too many to pick from.
 */
export const RULE_PARAMS = [
  'postType',
  'postCategory',
  'page',
  'pageParent',
  'category',
  'categoryParent',
] as const;

export type RuleParam = (typeof RULE_PARAMS)[number];

export const RULE_OPERATORS = ['is', 'isNot'] as const;

/** What the website's portal may do through the website API: read, or also add content. */
export const PORTAL_ACCESS = ['read', 'write'] as const;

/** `active` banners show while their dates allow; a draft or a paused one never does. */
export const BANNER_STATUSES = ['draft', 'active', 'paused'] as const;

/** An image with a link, or HTML such as an ad network's code. */
export const BANNER_KINDS = ['image', 'html'] as const;

/** A placement shows one banner picked by weight, or gives the site all of them to rotate. */
export const BANNER_ROTATIONS = ['random', 'all'] as const;

/** A `pending` comment waits for a moderator, and only an `approved` one shows on the website. */
export const COMMENT_STATUSES = ['pending', 'approved', 'spam'] as const;

export type CommentStatus = (typeof COMMENT_STATUSES)[number];

/** Who wrote a comment: a signed-in customer, a visitor who gave a name, or a team member. */
export const COMMENTER_KINDS = ['customer', 'guest', 'member'] as const;

/** What a library file is, by its type: how the library shows it and what a field takes. */
export const FILE_KINDS = ['image', 'video', 'audio', 'document', 'other'] as const;

/** What uses files (`content_file_uses`): the objects that hold a file's address. */
export const FILE_HOLDERS = [
  'post',
  'page',
  'category',
  'tag',
  'menu',
  'banner',
  'website',
] as const;

/** The tables whose rows hold files' addresses, without their `content_`. */
export const FILE_SOURCES = [
  'websites',
  'pages',
  'categories',
  'menu_items',
  'banners',
  'posts',
  'translations',
] as const;

export type FileHolder = (typeof FILE_HOLDERS)[number];

export const BANNER_DEVICES = ['desktop', 'mobile'] as const;
