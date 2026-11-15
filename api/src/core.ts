import type { PluginManifest } from '@erxes/core-contract';
import { createCoreClient } from '@erxes/plugin-sdk';
import { config, PLUGIN } from '#/config.ts';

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
  /** See the knowledge base: topics, categories and articles. */
  kbView: 'content.kb.view',
  /** Write, publish and delete knowledge base topics, categories and articles. */
  kbManage: 'content.kb.manage',
} as const;

/** One permission per language a member can be limited to, besides `content.language.all`. */
export const LANGUAGES = { mn: 'Mongolian', en: 'English' } as const;

export const languagePermission = (language: string) => `content.language.${language}`;

/**
 * What the plugin adds to core, sent on every start. Everything it names
 * starts with `content.`. A new scope waits for the owner's approval.
 */
export const manifest = {
  title: 'Content',
  description: 'Websites, posts, pages and menus for your sites',
  version: config.version,
  ui: { remote: 'content_ui', entry: config.uiEntryUrl },
  api: { url: `${config.publicUrl}/api` },
  scopes: [],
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
    { action: PERMISSIONS.kbView, label: 'View the knowledge base', group: 'Content' },
    { action: PERMISSIONS.kbManage, label: 'Manage the knowledge base', group: 'Content' },
    ...Object.entries(LANGUAGES).map(([code, name]) => ({
      action: languagePermission(code),
      label: `Write in ${name}`,
      group: 'Content',
    })),
  ],
} satisfies PluginManifest;
