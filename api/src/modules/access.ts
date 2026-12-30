import type { PluginMember } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { eq, sql } from 'drizzle-orm';
import { languagePermission, PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { websites } from '#/db/schema/websites.ts';

export type Website = typeof websites.$inferSelect;

export const isOwner = (member: PluginMember) => member.role === 'owner';

/** Whether the member may open a website: open to all, or assigned to them. Owners always may. */
export const canOpen = (member: PluginMember) =>
  isOwner(member)
    ? sql<boolean>`true`
    : sql<boolean>`(${websites.accessPolicy} = 'open' or ${member.userId} = any(${websites.memberIds}))`;

/**
 * The website, if it exists in the member's organisation and they may open it.
 * `lock` takes the row for the transaction, which serialises slug and number
 * choices between concurrent writes to one website.
 */
export const openWebsite = async (
  tx: Tx,
  member: PluginMember,
  websiteId: string,
  { lock = false } = {},
): Promise<Website> => {
  const query = tx
    .select({ website: websites, canOpen: canOpen(member) })
    .from(websites)
    .where(eq(websites.id, websiteId));

  const [found] = await (lock ? query.for('update') : query);

  if (!found) throw new ORPCError('NOT_FOUND', { message: 'No such website' });

  if (!found.canOpen) {
    throw new ORPCError('FORBIDDEN', { message: 'You are not assigned to this website' });
  }

  return found.website;
};

/** Takes the website row for the rest of the transaction, without the member check. */
export const lockWebsite = async (tx: Tx, websiteId: string) => {
  const [website] = await tx
    .select()
    .from(websites)
    .where(eq(websites.id, websiteId))
    .for('update');

  if (!website) throw new ORPCError('NOT_FOUND', { message: 'No such website' });

  return website;
};

/** Throws FORBIDDEN unless the member holds one of the actions. */
export const requireAny = (member: PluginMember, ...actions: string[]) => {
  if (!actions.some((action) => member.can(action))) {
    throw new ORPCError('FORBIDDEN', {
      message: `You need the ${actions.join(' or ')} permission`,
    });
  }
};

/**
 * Members without `all_authors` see and change only the posts they wrote; `post-scope.ts`
 * narrows what any member sees to their categories and post types.
 */
export const seesAllAuthors = (member: PluginMember) =>
  isOwner(member) || member.can(PERMISSIONS.allAuthors);

/** Whether the member may read the website's reports and every writer's. */
export const seesReports = (member: PluginMember) =>
  isOwner(member) || member.can(PERMISSIONS.reports);

/** Website reports cover everyone's work, so only members given them may read them. */
export const requireReports = (member: PluginMember) => {
  if (!seesReports(member)) {
    throw new ORPCError('FORBIDDEN', { message: 'Reports need the reports.view permission' });
  }
};

/** Whether the member may write content in this language. */
export const canWriteIn = (member: PluginMember, language: string) =>
  isOwner(member) ||
  member.can(PERMISSIONS.allLanguages) ||
  member.can(languagePermission(language));

export const requireLanguage = (member: PluginMember, language: string) => {
  if (!canWriteIn(member, language)) {
    throw new ORPCError('FORBIDDEN', { message: `You can't write in ${language}` });
  }
};

/**
 * The language to work in: the one asked for, or the website's default.
 * It must be one the website offers and the member may write in.
 */
export const workingLanguage = (
  member: PluginMember,
  website: Pick<Website, 'language' | 'languages'>,
  requested?: string,
) => {
  const language = requested ?? website.language;

  if (!website.languages.includes(language)) {
    throw new ORPCError('BAD_REQUEST', { message: `This website has no ${language} version` });
  }

  requireLanguage(member, language);

  return language;
};

/**
 * The language to read in: the one asked for; else the default if the member
 * may work in it; else their only language on this website.
 */
export const readingLanguage = (
  member: PluginMember,
  website: Pick<Website, 'language' | 'languages'>,
  requested?: string,
) => {
  if (requested || canWriteIn(member, website.language)) {
    return workingLanguage(member, website, requested);
  }

  const theirs = website.languages.filter((language) => canWriteIn(member, language));

  if (theirs.length === 1 && theirs[0]) return theirs[0];

  if (!theirs.length) {
    throw new ORPCError('FORBIDDEN', { message: "You can't work in this website's languages" });
  }

  throw new ORPCError('BAD_REQUEST', { message: 'Choose a language' });
};
