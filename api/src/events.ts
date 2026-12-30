import type { PluginManifest } from '@erxes/core-contract';

/** What content publishes: core's Activity tabs show them, and automations start from them. */
export const EVENTS = {
  postCreated: 'content.post.created',
  postChanged: 'content.post.changed',
  postPublished: 'content.post.published',
  postScheduled: 'content.post.scheduled',
  postUnpublished: 'content.post.unpublished',
  postArchived: 'content.post.archived',
  postTranslated: 'content.post.translated',
  postCopied: 'content.post.copied',
  postTrashed: 'content.post.trashed',
  postRestored: 'content.post.restored',
  postDeleted: 'content.post.deleted',
  postNotified: 'content.post.notified',
  postCommented: 'content.post.commented',
  pageCreated: 'content.page.created',
  pageChanged: 'content.page.changed',
  pagePublished: 'content.page.published',
  pageUnpublished: 'content.page.unpublished',
  pageBlocksChanged: 'content.page.blocks_changed',
  pageTranslated: 'content.page.translated',
  pageDeleted: 'content.page.deleted',
  websiteCreated: 'content.website.created',
  websiteChanged: 'content.website.changed',
  websiteLanguageAdded: 'content.website.language_added',
  websiteLanguageRemoved: 'content.website.language_removed',
  websiteStructureChanged: 'content.website.structure_changed',
} as const;

/**
 * The records with a timeline in erxes: core's Activity tab on each. An event's `entityType`
 * names the timeline it belongs on, and `entityId` the record. Tags, categories, menu entries,
 * post types and field groups are a website's structure and have none.
 */
export const TIMELINES = {
  post: 'content.post',
  page: 'content.page',
  website: 'content.website',
} as const;

// The colours of content entries on a timeline.
const BLUE = '#3B85F4';
const GREEN = '#27AE60';
const YELLOW = '#F7CE53';
const RED = '#EA475D';
const PURPLE = '#7C3AED';
const GREY = '#888888';

/** How core shows each on a timeline. */
export const ACTIVITY_TYPES = [
  { type: EVENTS.postCreated, label: 'Post created', icon: 'IconFileText', color: BLUE },
  { type: EVENTS.postChanged, label: 'Post edited', icon: 'IconFileText', color: GREY },
  { type: EVENTS.postPublished, label: 'Post published', icon: 'IconFileText', color: GREEN },
  {
    type: EVENTS.postScheduled,
    label: 'Post scheduled',
    icon: 'IconCalendarEvent',
    color: YELLOW,
  },
  { type: EVENTS.postUnpublished, label: 'Post unpublished', icon: 'IconFileText', color: GREY },
  { type: EVENTS.postArchived, label: 'Post archived', icon: 'IconPackage', color: GREY },
  { type: EVENTS.postTranslated, label: 'Post translated', icon: 'IconMessage', color: PURPLE },
  { type: EVENTS.postCopied, label: 'Post copied', icon: 'IconFileText', color: BLUE },
  {
    type: EVENTS.postTrashed,
    label: 'Post moved to the Trash',
    icon: 'IconFileText',
    color: RED,
  },
  { type: EVENTS.postRestored, label: 'Post restored', icon: 'IconFileText', color: GREEN },
  { type: EVENTS.postDeleted, label: 'Post deleted', icon: 'IconFileText', color: RED },
  { type: EVENTS.postNotified, label: 'Sent to subscribers', icon: 'IconBell', color: GREEN },
  { type: EVENTS.postCommented, label: 'New comment', icon: 'IconMessage', color: BLUE },
  { type: EVENTS.pageCreated, label: 'Page created', icon: 'IconFileText', color: BLUE },
  { type: EVENTS.pageChanged, label: 'Page edited', icon: 'IconFileText', color: GREY },
  { type: EVENTS.pagePublished, label: 'Page published', icon: 'IconFileText', color: GREEN },
  { type: EVENTS.pageUnpublished, label: 'Page unpublished', icon: 'IconFileText', color: GREY },
  {
    type: EVENTS.pageBlocksChanged,
    label: 'Page blocks changed',
    icon: 'IconChecklist',
    color: PURPLE,
  },
  { type: EVENTS.pageTranslated, label: 'Page translated', icon: 'IconMessage', color: PURPLE },
  { type: EVENTS.pageDeleted, label: 'Page deleted', icon: 'IconFileText', color: RED },
  { type: EVENTS.websiteCreated, label: 'Website created', icon: 'IconStar', color: BLUE },
  { type: EVENTS.websiteChanged, label: 'Settings changed', icon: 'IconChecklist', color: GREY },
  {
    type: EVENTS.websiteLanguageAdded,
    label: 'Language added',
    icon: 'IconMessage',
    color: GREEN,
  },
  {
    type: EVENTS.websiteLanguageRemoved,
    label: 'Language removed',
    icon: 'IconMessage',
    color: RED,
  },
  {
    type: EVENTS.websiteStructureChanged,
    label: 'Categories, tags or menus changed',
    icon: 'IconHierarchy',
    color: GREY,
  },
] satisfies PluginManifest['activityTypes'];

/** What the manifest tells core of each. */
export const PUBLISHED_EVENTS = [
  { type: EVENTS.postCreated, label: 'Post created', subject: 'customer' },
  { type: EVENTS.postChanged, label: 'Post field changed' },
  { type: EVENTS.postPublished, label: 'Post published', subject: 'customer' },
  { type: EVENTS.postScheduled, label: 'Post scheduled', subject: 'customer' },
  { type: EVENTS.postUnpublished, label: 'Post moved back to draft', subject: 'customer' },
  { type: EVENTS.postArchived, label: 'Post archived', subject: 'customer' },
  { type: EVENTS.postTranslated, label: 'Post translated' },
  { type: EVENTS.postCopied, label: 'Post copied' },
  { type: EVENTS.postTrashed, label: 'Post moved to the Trash', subject: 'customer' },
  { type: EVENTS.postRestored, label: 'Post restored from the Trash', subject: 'customer' },
  { type: EVENTS.postDeleted, label: 'Post deleted', subject: 'customer' },
  { type: EVENTS.postNotified, label: 'Post sent to subscribers' },
  { type: EVENTS.postCommented, label: 'Comment shown on a post' },
  { type: EVENTS.pageCreated, label: 'Page created' },
  { type: EVENTS.pageChanged, label: 'Page field changed' },
  { type: EVENTS.pagePublished, label: 'Page published' },
  { type: EVENTS.pageUnpublished, label: 'Page unpublished' },
  { type: EVENTS.pageBlocksChanged, label: 'Page blocks changed' },
  { type: EVENTS.pageTranslated, label: 'Page translated' },
  { type: EVENTS.pageDeleted, label: 'Page deleted' },
  { type: EVENTS.websiteCreated, label: 'Website created' },
  { type: EVENTS.websiteChanged, label: 'Website setting changed' },
  { type: EVENTS.websiteLanguageAdded, label: 'Website language added' },
  { type: EVENTS.websiteLanguageRemoved, label: 'Website language removed' },
  { type: EVENTS.websiteStructureChanged, label: 'Website category, tag or menu changed' },
] satisfies PluginManifest['events'];
