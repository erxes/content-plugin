/** How the log words one field: its label and its values, as English source text. */
export interface LoggedField {
  label: string;
  /** What its value is, when not text, a number or on and off; `hidden` ones mean nothing shown. */
  kind?: 'choice' | 'date' | 'hidden' | 'language' | 'member' | 'permission' | 'record';
  /** Each choice's own words, when its name does not say it. */
  choices?: Record<string, string>;
}

/** Fields whose name means something else on one type of record. */
const OWN_FIELDS: Record<string, LoggedField> = {
  'website.kind': {
    label: 'Website type',
    choices: { site: 'Company website', news: 'News website' },
  },
  'banner.kind': { label: 'Kind', choices: { image: 'Image', html: 'HTML' } },
  'menu.kind': { label: 'Menu' },
};

const FIELDS: Record<string, LoggedField> = {
  title: { label: 'Title' },
  name: { label: 'Name' },
  label: { label: 'Label' },
  pluralLabel: { label: 'Plural name' },
  slug: { label: 'Slug' },
  code: { label: 'Code' },
  description: { label: 'Description' },
  content: { label: 'Content' },
  excerpt: { label: 'Excerpt' },
  blocks: { label: 'Blocks' },
  status: { label: 'Status', kind: 'choice' },
  type: { label: 'Post type', kind: 'record' },
  typeIds: { label: 'Post types', kind: 'record' },
  parentId: { label: 'Parent', kind: 'record' },
  categoryIds: { label: 'Categories', kind: 'record' },
  tagIds: { label: 'Tags', kind: 'record' },
  targetIds: { label: 'Target', kind: 'record' },
  placementIds: { label: 'Placements', kind: 'record' },
  pinnedPostIds: { label: 'Pinned posts' },
  authorId: { label: 'Author', kind: 'member' },
  authorName: { label: 'Byline' },
  featured: { label: 'Featured' },
  scheduledAt: { label: 'Publish time', kind: 'date' },
  publishedAt: { label: 'Publish date', kind: 'date' },
  archiveAt: { label: 'Archive at', kind: 'date' },
  seoTitle: { label: 'SEO title' },
  seoDescription: { label: 'SEO description' },
  seoKeywords: { label: 'SEO keywords' },
  seoImage: { label: 'SEO image' },
  commentsOpen: { label: 'Take comments' },
  // A redirect's.
  fromPath: { label: 'Old address' },
  toUrl: { label: 'Opens' },
  // A library file's.
  alt: { label: 'Alt text' },
  caption: { label: 'Caption' },
  credit: { label: 'Credit' },
  folderId: { label: 'Folder', kind: 'record' },
  // A library folder's.
  shared: { label: 'Shared' },
  reactions: { label: 'Reactions', kind: 'choice' },
  thumbnail: { label: 'Thumbnail' },
  coverImage: { label: 'Cover image', kind: 'hidden' },
  images: { label: 'Images' },
  video: { label: 'Video' },
  audio: { label: 'Audio' },
  documents: { label: 'Documents' },
  attachments: { label: 'Attachments' },
  pdfAttachment: { label: 'PDF' },
  videoUrl: { label: 'Video URL' },
  customFieldsData: { label: 'Custom fields' },
  layout: { label: 'Layout' },
  colorCode: { label: 'Color' },
  order: { label: 'Order' },
  icon: { label: 'Icon', kind: 'hidden' },
  // A menu entry's.
  linkType: { label: 'Links to', kind: 'choice' },
  url: { label: 'Address' },
  openInNewTab: { label: 'Open in a new tab' },
  // A custom field group's and a post type's.
  rules: { label: 'Shows when' },
  fields: { label: 'Fields' },
  isActive: { label: 'Active' },
  // A banner's and a placement's.
  advertiserId: { label: 'Advertiser', kind: 'hidden' },
  link: { label: 'Link' },
  altText: { label: 'Alt text' },
  newTab: { label: 'Open in a new tab' },
  startsAt: { label: 'Starts', kind: 'date' },
  endsAt: { label: 'Ends', kind: 'date' },
  weight: { label: 'Weight' },
  languages: { label: 'Languages', kind: 'language' },
  devices: { label: 'Devices', kind: 'choice' },
  image: { label: 'Image' },
  mobileImage: { label: 'Image on phones' },
  html: { label: 'HTML' },
  width: { label: 'Width (px)' },
  height: { label: 'Height (px)' },
  rotation: {
    label: 'Shows',
    choices: {
      all: 'Every banner, for the website to rotate',
      random: 'One banner, picked by weight',
    },
  },
  afterParagraph: { label: 'After paragraph' },
  // A role's and a member's.
  permissions: { label: 'Permissions', kind: 'permission' },
  role: { label: 'Role', kind: 'choice' },
  // The website's settings.
  domain: { label: 'Domain' },
  publicUrl: { label: 'Public URL' },
  previewUrl: { label: 'Preview page' },
  metaTitle: { label: 'SEO title' },
  shortTitle: { label: 'Short title' },
  metaDescription: { label: 'SEO description' },
  metaKeywords: { label: 'SEO keywords' },
  metaImage: { label: 'Share image' },
  siteLogo: { label: 'Logo' },
  favicon: { label: 'Favicon' },
  watermark: { label: 'Watermark' },
  googleTrackingId: { label: 'Google tracking ID' },
  googleTagManagerId: { label: 'Google Tag Manager ID' },
  customScripts: { label: 'Custom scripts' },
  defaultPostStatus: { label: 'Status of new posts', kind: 'choice' },
  allowComments: { label: 'Allow comments' },
  commentApproval: { label: 'Approve comments first' },
  guestComments: { label: 'Comment without signing in' },
  spellCheck: { label: 'Mongolian spell check' },
  postListPaging: {
    label: 'Post list loads',
    choices: { scroll: 'As you scroll', pages: 'Page by page' },
  },
  postListPerPage: { label: 'Posts per page' },
  postDateline: { label: 'Dateline' },
  bannersEnabled: { label: 'Banners' },
  mediaEnabled: { label: 'Media' },
  postReactions: { label: 'Reactions on posts', kind: 'choice' },
  language: { label: 'Default language', kind: 'language' },
  postUrlField: { label: 'Post addresses use', kind: 'choice' },
  postUrlPrefix: { label: 'Post address prefix' },
  languagePaths: { label: 'Languages in post addresses' },
  categoryUrl: { label: 'Category address' },
  accessPolicy: {
    label: 'Who can open it',
    choices: { open: 'Every member with content access', assigned: 'Only assigned members' },
  },
  memberIds: { label: 'Assigned members', kind: 'member' },
  portalId: { label: 'Portal', kind: 'hidden' },
  portalAccess: {
    label: 'Website API',
    choices: { read: 'Read published content', write: 'Add posts and content' },
  },
  portalApiEnabled: { label: 'Website API' },
};

/** A field of a type of record, by the name the API gives it; undefined for one not known here. */
export const loggedField = (objectType: string, field: string): LoggedField | undefined =>
  OWN_FIELDS[`${objectType}.${field}`] ?? FIELDS[field];
