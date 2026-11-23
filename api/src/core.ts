import type { PluginManifest } from '@erxes/core-contract';
import { createCoreClient } from '@erxes/plugin-sdk';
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
  /** A website was added, renamed, moved or deleted: core's copy follows (`websites/sign-in.ts`). */
  saveWebsite: 'websites.save-in-core',
} as const;

/** Core's events content follows: subscriptions and customers' posts move with the customer. */
export const CUSTOMER_EVENTS = ['core.customer.merged', 'core.customer.deleted'] as const;

/** The actions members can be granted in core's roles. */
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
  /** Websites, their settings and API keys, pages, menus, categories, tags, types and fields. */
  manage: 'content.website.manage',
  /** Write in every language; otherwise only the languages below. */
  allLanguages: 'content.language.all',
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
  postDeleted: 'content.post.deleted',
  postNotified: 'content.post.notified',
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
  websiteKeyCreated: 'content.website.key_created',
  websiteKeyReplaced: 'content.website.key_replaced',
  websiteKeyDeleted: 'content.website.key_deleted',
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
  // the website one for /public/v1.
  api: {
    url: `${config.publicUrl}/api`,
    docs: [
      { audience: 'member', path: '/openapi/member.json' },
      { audience: 'website', path: '/openapi/website.json' },
    ],
  },
  // notifications:write: a post that goes live reaches its subscribers (`posts/notify.ts`).
  // customers:read: core sends customer merges and deletions (`subscriptions/customers.ts`).
  // websites:write: each website is one customers sign in to (`websites/sign-in.ts`).
  // products:read: a products custom field's products, for websites (`/public/v1/products`).
  scopes: [
    'notifications:write',
    'customers:read',
    'files:read',
    'websites:write',
    'products:read',
  ],
  jobs: [
    { name: JOBS.notifySubscribers, retry: { attempts: 8, delay: 60, maxDelay: 3600 } },
    { name: JOBS.saveWebsite, retry: { attempts: 8, delay: 30, maxDelay: 3600 } },
    // Queued for each post's time; the cron settles any a lost job left behind.
    {
      name: JOBS.settleSchedule,
      cron: '*/15 * * * *',
      retry: { attempts: 5, delay: 30, maxDelay: 600 },
    },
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
    { action: PERMISSIONS.allAuthors, label: "Work on everyone's posts", group: 'Content' },
    {
      action: PERMISSIONS.manage,
      label: 'Manage websites, pages, menus and categories',
      group: 'Content',
    },
    { action: PERMISSIONS.allLanguages, label: 'Write in every language', group: 'Content' },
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
    { type: EVENTS.postDeleted, label: 'Post deleted', icon: 'IconFileText', color: RED },
    { type: EVENTS.postNotified, label: 'Sent to subscribers', icon: 'IconBell', color: GREEN },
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
    { type: EVENTS.websiteKeyCreated, label: 'API key created', icon: 'IconTicket', color: GREEN },
    {
      type: EVENTS.websiteKeyReplaced,
      label: 'API key replaced',
      icon: 'IconTicket',
      color: YELLOW,
    },
    { type: EVENTS.websiteKeyDeleted, label: 'API key deleted', icon: 'IconTicket', color: RED },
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
    { type: EVENTS.postDeleted, label: 'Post deleted', subject: 'customer' },
    { type: EVENTS.postNotified, label: 'Post sent to subscribers' },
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
    { type: EVENTS.websiteKeyCreated, label: 'Website API key created' },
    { type: EVENTS.websiteKeyReplaced, label: 'Website API key replaced' },
    { type: EVENTS.websiteKeyDeleted, label: 'Website API key deleted' },
  ],
} satisfies PluginManifest;
