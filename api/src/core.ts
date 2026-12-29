import type { PluginManifest } from '@erxes/core-contract';
import { createCoreClient } from '@erxes/plugin-sdk';
import { ASSISTANT_SKILLS } from '#/assistant.ts';
import { config, PLUGIN } from '#/config.ts';
import { MONGOLIAN } from '#/mongolian.ts';
import { RELATIONS } from '#/relations.ts';

/**
 * Core, called as this plugin: `core.forOrg(orgId).customers.get({ id })`.
 * Tokens last 15 minutes and carry the scopes the organisation granted.
 * Call core from the API only, outside request transactions.
 */
export const core = createCoreClient({
  coreUrl: config.coreUrl,
  plugin: PLUGIN,
  clientSecret: config.pluginSecret,
});

/** Background jobs core runs at `/api/jobs/<name>` (`src/deliveries.ts`). */
export const JOBS = {
  /** A post went live: send it to the customers who follow its website or categories. */
  notifySubscribers: 'posts.notify-subscribers',
  /** Scheduled posts go live and expired ones are archived (`posts/schedule.ts`). */
  settleSchedule: 'posts.settle-schedule',
  /** A live post was saved: watermark its new images (`watermarks/job.ts`). */
  watermark: 'posts.watermark',
  /** A review was asked for or decided: tell the editors or the writer (`reviews/notices.ts`). */
  reviewNotice: 'posts.review-notice',
  /** Posts, pages, categories, tags and menu entries in the Trash for 30 days are deleted forever (`trash/purge.ts`). */
  purgeTrash: 'posts.purge-trash',
} as const;

/** What members hear of a post's review, as core's notification kinds (`reviews/notices.ts`). */
export const REVIEW_NOTICES = {
  /** A writer asked: the editors who may publish the post hear it. */
  requested: 'content.post.review_requested',
  /** An editor published or scheduled it: the writer hears it. */
  approved: 'content.post.review_approved',
  /** An editor sent it back with a note: the writer hears it. */
  returned: 'content.post.review_returned',
  /** An editor took it on: the writer hears it. */
  accepted: 'content.post.review_accepted',
} as const;

/** Core's events content follows: subscriptions and customers' posts move with the customer. */
export const CUSTOMER_EVENTS = ['core.customer.merged', 'core.customer.deleted'] as const;

/**
 * Content's actions. Content's own roles grant them (`modules/team/`), not core's: core only
 * declares them, for API documents, timelines and keys.
 */
export const PERMISSIONS = {
  /** See websites and their posts, pages, menus and categories. */
  view: 'content.post.view',
  /** Write posts that go live at once. */
  publish: 'content.post.publish',
  /** Write posts that wait as drafts for someone with `approve`. */
  submit: 'content.post.submit',
  /** Change posts. */
  edit: 'content.post.edit',
  /** Publish, schedule or archive posts, and change published ones. */
  approve: 'content.post.approve',
  delete: 'content.post.delete',
  /** Work on everyone's posts; without it a member sees and changes only their own. */
  allAuthors: 'content.post.all_authors',
  /**
   * See and fill in custom fields on posts, pages and categories. Without it their values are
   * never sent to the member, and what they save leaves them as they were.
   */
  customFields: 'content.post.custom_fields',
  /** Websites and their settings, pages, menus, categories, tags, types and fields. */
  manage: 'content.website.manage',
  /** Write in every language; otherwise only the languages below. */
  allLanguages: 'content.language.all',
  /**
   * Bring posts and pages over from an old site as they stood: ids, dates, slugs, views and
   * authors. Owners only: no role is given it by default.
   */
  import: 'content.post.import',
  /** Banners, their placements and their report, on websites that have banners on. */
  banners: 'content.banner.manage',
  /** Approve, answer and delete visitors' comments on the posts the member may see. */
  comments: 'content.comment.moderate',
  /** Content's members and roles: who may do what, in which languages and categories. */
  team: 'content.team.manage',
  /**
   * The website's reports and every writer's: figures on everyone's posts, read only. Without it a
   * member sees only their own report.
   */
  reports: 'content.reports.view',
  /** The website's activity log: what everyone did on it, read only. */
  activity: 'content.activity.view',
} as const;

/** One permission per language a member can be limited to, besides `content.language.all`. */
export const LANGUAGES = { mn: 'Mongolian', en: 'English' } as const;

export const languagePermission = (language: string) => `content.language.${language}`;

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

/**
 * What the plugin adds to core, sent on every start. Everything it names
 * starts with `content.`. A new scope waits for the owner's approval.
 */
export const manifest = {
  title: 'Content',
  translations: { mn: MONGOLIAN },
  description: 'Websites, posts, pages and menus for your sites',
  version: config.version,
  ui: { remote: 'content_ui', entry: config.uiEntryUrl },
  // `server.ts` serves the procedures as REST at /api/v1 and their documents here,
  // the portal one for /portal/v1.
  api: {
    url: `${config.publicUrl}/api`,
    docs: [
      { audience: 'member', path: '/openapi/member.json' },
      { audience: 'portal', path: '/openapi/portal.json' },
    ],
  },
  // notifications:write: a post that goes live reaches its subscribers (`posts/notify.ts`).
  // customers:read: core sends customer merges and deletions (`customer-events.ts`), and the name
  // a customer's comment is signed with (`public/comments.ts`).
  // portals:write: a website joins the portal customers sign in to (`websites/sign-in.ts`).
  // products:read: a products custom field's products, for websites (`/portal/v1/products`).
  // files:write: a post's watermarked images are stored as files of their own (`watermarks/`).
  // users:read: the editors a review request goes to (`reviews/notices.ts`), and the name and photo
  // a member's post is signed with, for websites (`public/authors.ts`).
  scopes: [
    'notifications:write',
    'customers:read',
    'files:read',
    'files:write',
    'portals:write',
    'products:read',
    'users:read',
  ],
  notificationKinds: [
    {
      kind: REVIEW_NOTICES.requested,
      label: 'Post waiting for review',
      description: 'A writer asked editors to review and publish a draft.',
    },
    {
      kind: REVIEW_NOTICES.approved,
      label: 'Post approved',
      description: 'An editor published or scheduled a post you sent for review.',
    },
    {
      kind: REVIEW_NOTICES.returned,
      label: 'Post sent back',
      description: 'An editor sent a post you sent for review back with what to change.',
    },
    {
      kind: REVIEW_NOTICES.accepted,
      label: 'Post accepted',
      description: 'An editor took on a post you sent for review.',
    },
  ],
  jobs: [
    { name: JOBS.notifySubscribers, retry: { attempts: 8, delay: 60, maxDelay: 3600 } },
    { name: JOBS.watermark, retry: { attempts: 6, delay: 30, maxDelay: 1800 } },
    { name: JOBS.reviewNotice, retry: { attempts: 6, delay: 30, maxDelay: 1800 } },
    // Queued for each post's time; the cron settles any a lost job left behind.
    {
      name: JOBS.settleSchedule,
      cron: '*/15 * * * *',
      retry: { attempts: 5, delay: 30, maxDelay: 600 },
    },
    // Once a day: what is in the Trash for 30 days is deleted forever.
    { name: JOBS.purgeTrash, cron: '0 3 * * *', retry: { attempts: 5, delay: 60, maxDelay: 3600 } },
  ],
  subscriptions: [...CUSTOMER_EVENTS],
  // The websites and categories customers follow, in core's customer filter (`relations.ts`).
  relations: RELATIONS,
  permissions: [
    { action: PERMISSIONS.view, label: 'View websites and posts', group: 'Content' },
    { action: PERMISSIONS.publish, label: 'Write and publish posts', group: 'Content' },
    { action: PERMISSIONS.submit, label: 'Write posts for review', group: 'Content' },
    { action: PERMISSIONS.edit, label: 'Edit posts', group: 'Content' },
    { action: PERMISSIONS.approve, label: 'Approve and publish posts', group: 'Content' },
    { action: PERMISSIONS.delete, label: 'Delete posts', group: 'Content' },
    {
      action: PERMISSIONS.allAuthors,
      label: "See and work on everyone's posts",
      description: 'Without it, a member sees and changes only the posts they wrote.',
      group: 'Content',
    },
    {
      action: PERMISSIONS.customFields,
      label: 'See and fill in custom fields',
      description:
        'On posts, pages and categories. Without it, a member neither sees nor changes their values.',
      group: 'Content',
    },
    {
      action: PERMISSIONS.manage,
      label: 'Manage websites, pages, menus and categories',
      group: 'Content',
    },
    { action: PERMISSIONS.allLanguages, label: 'Write in every language', group: 'Content' },
    {
      action: PERMISSIONS.import,
      label: 'Import posts and pages from an old site',
      group: 'Content',
    },
    {
      action: PERMISSIONS.banners,
      label: 'Manage banners and see their report',
      group: 'Content',
    },
    {
      action: PERMISSIONS.comments,
      label: 'Moderate comments',
      description: "Approve, answer and delete visitors' comments on the posts they can see.",
      group: 'Content',
    },
    { action: PERMISSIONS.team, label: 'Manage members and roles', group: 'Content' },
    {
      action: PERMISSIONS.reports,
      label: 'View all reports',
      description:
        "The website's reports and every writer's. Without it, a member sees only their own report.",
      group: 'Content',
    },
    {
      action: PERMISSIONS.activity,
      label: 'View the activity log',
      description: 'What everyone did on the website, and when.',
      group: 'Content',
    },
    ...Object.entries(LANGUAGES).map(([code, name]) => ({
      action: languagePermission(code),
      label: `Write in ${name}`,
      group: 'Content',
    })),
  ],
  timelines: [
    { type: TIMELINES.post, label: 'Post', permission: PERMISSIONS.view },
    { type: TIMELINES.page, label: 'Page', permission: PERMISSIONS.view },
    { type: TIMELINES.website, label: 'Website', permission: PERMISSIONS.view },
  ],
  activityTypes: [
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
  ],
  events: [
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
  ],
  assistant: { skills: ASSISTANT_SKILLS },
} satisfies PluginManifest;
