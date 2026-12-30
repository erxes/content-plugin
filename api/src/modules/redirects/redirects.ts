import {
  type FilterFields,
  compileFilter,
  escapeLike,
  FilterParam,
} from '@erxes/plugin-sdk/filter';
import { ORPCError } from '@orpc/server';
import { and, count, desc, eq, ilike, ne, or } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { type Tx, uniqueViolation } from '#/db/client.ts';
import { REDIRECT_PATH_INDEX, redirects } from '#/db/schema/addresses.ts';
import { reads, writes } from '#/orpc.ts';
import { openWebsite } from '../access.ts';
import { trackFields } from '../activity.ts';
import { recordActivity, recordChanges } from '../activity-log/record.ts';
import { Id, Paging } from '../inputs.ts';
import { columnsOf, Removed } from '../outputs.ts';

const columns = columnsOf(redirects);

export const redirectColumns = columns;

export const Redirect = createSelectSchema(redirects).omit({ orgId: true });

type Redirect = z.infer<typeof Redirect>;

/** `/old-page/#top` and `https://news.mn/old-page` → `/old-page`: the path and query a visitor asks for. */
export const pathOf = (address: string) => {
  const url = URL.parse(address, 'http://website');

  if (!url) return address;

  return `${url.pathname.replace(/\/+$/u, '') || '/'}${url.search}`;
};

/** A path on the website, or a full web address; never `javascript:` or `//elsewhere`. */
const isAddress = (value: string) =>
  /^\/(?!\/)/u.test(value) || ['http:', 'https:'].includes(URL.parse(value)?.protocol ?? '');

const Address = z.string().trim().min(1).max(2000);

const FromPath = Address.refine(isAddress, 'Start it with /').transform(pathOf);

const ToUrl = Address.refine(isAddress, 'Start it with / or https://');

const REDIRECT_FIELDS = {
  'subject.fromPath': { type: 'text', expr: redirects.fromPath },
  'subject.toUrl': { type: 'text', expr: redirects.toUrl },
  'subject.createdBy': { type: 'member', expr: redirects.createdBy },
  'subject.createdAt': { type: 'date', expr: redirects.createdAt },
} satisfies FilterFields;

const list = reads(PERMISSIONS.view)
  .route({
    summary:
      "Lists a website's redirects, old addresses that open another, newest first, by search or filter",
  })
  .input(
    Paging.extend({
      websiteId: Id,
      search: z.string().trim().max(200).optional(),
      filter: FilterParam.optional(),
    }),
  )
  .output(z.object({ redirects: z.array(Redirect), totalCount: z.number() }))
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);
    const pattern = input.search ? `%${escapeLike(input.search)}%` : undefined;

    const where = and(
      eq(redirects.websiteId, website.id),
      pattern ? or(ilike(redirects.fromPath, pattern), ilike(redirects.toUrl, pattern)) : undefined,
      compileFilter(REDIRECT_FIELDS, input.filter, { me: member.userId }),
    );

    const rows = await tx
      .select(columns)
      .from(redirects)
      .where(where)
      .orderBy(desc(redirects.createdAt), desc(redirects.id))
      .limit(input.perPage)
      .offset((input.page - 1) * input.perPage);

    const [total] = await tx.select({ value: count() }).from(redirects).where(where);

    return { redirects: rows, totalCount: total?.value ?? 0 };
  });

const openRedirect = async (tx: Tx, id: string) => {
  const [redirect] = await tx.select(columns).from(redirects).where(eq(redirects.id, id));

  if (!redirect) throw new ORPCError('NOT_FOUND', { message: 'No such redirect' });

  return redirect;
};

const get = reads(PERMISSIONS.view)
  .route({ summary: 'Returns one redirect' })
  .input(z.object({ id: Id }))
  .output(Redirect)
  .handler(async ({ input, context: { tx, member } }) => {
    const redirect = await openRedirect(tx, input.id);

    await openWebsite(tx, member, redirect.websiteId);

    return redirect;
  });

/**
 * A visitor takes one step: a redirect never opens an address that redirects again. Redirects that
 * led to `fromPath` now go straight to `toUrl`.
 */
const straighten = async (
  tx: Tx,
  websiteId: string,
  { fromPath, toUrl }: Pick<Redirect, 'fromPath' | 'toUrl'>,
  exceptId = '',
) => {
  const target = toUrl.startsWith('/') ? pathOf(toUrl) : null;

  if (target === fromPath) {
    throw new ORPCError('BAD_REQUEST', { message: 'It would open itself' });
  }

  const others = and(eq(redirects.websiteId, websiteId), ne(redirects.id, exceptId));

  if (target) {
    const [next] = await tx
      .select({ toUrl: redirects.toUrl })
      .from(redirects)
      .where(and(others, eq(redirects.fromPath, target)));

    if (next) {
      throw new ORPCError('BAD_REQUEST', {
        message: `${target} opens ${next.toUrl} itself: choose that address`,
      });
    }
  }

  await tx
    .update(redirects)
    .set({ toUrl })
    .where(and(others, eq(redirects.toUrl, fromPath)));
};

const pathTaken = (error: unknown): never => {
  if (uniqueViolation(error) === REDIRECT_PATH_INDEX) {
    throw new ORPCError('CONFLICT', { message: 'This address has a redirect already' });
  }

  throw error;
};

const objectOf = ({ id, websiteId, fromPath }: Redirect) => ({
  websiteId,
  objectType: 'redirect' as const,
  objectId: id,
  objectName: fromPath,
});

const create = writes(PERMISSIONS.manage)
  .route({ summary: 'Makes an old address of a website open another one' })
  .input(z.object({ websiteId: Id, fromPath: FromPath, toUrl: ToUrl }))
  .output(Redirect)
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId, { lock: true });

    await straighten(tx, website.id, input);

    const [redirect] = await tx
      .insert(redirects)
      .values({ ...input, orgId: website.orgId, createdBy: member.userId })
      .returning(columns)
      .catch(pathTaken);

    if (!redirect) throw new ORPCError('INTERNAL_SERVER_ERROR');

    await recordActivity(tx, member, [{ ...objectOf(redirect), action: 'created' }]);

    return redirect;
  });

const TRACKED = trackFields<keyof Redirect>(['fromPath', 'toUrl']);

const update = writes(PERMISSIONS.manage)
  .route({ summary: "Changes a redirect's old address or where it opens" })
  .input(z.object({ id: Id, fromPath: FromPath.optional(), toUrl: ToUrl.optional() }))
  .output(Redirect)
  .handler(async ({ input: { id, ...change }, context: { tx, member } }) => {
    const existing = await openRedirect(tx, id);

    await openWebsite(tx, member, existing.websiteId, { lock: true });
    await straighten(tx, existing.websiteId, { ...existing, ...change }, id);

    const [redirect] = await tx
      .update(redirects)
      .set({ ...change, updatedAt: new Date() })
      .where(eq(redirects.id, id))
      .returning(columns)
      .catch(pathTaken);

    if (!redirect) throw new ORPCError('NOT_FOUND', { message: 'No such redirect' });

    await recordChanges(
      tx,
      member,
      objectOf(redirect),
      { before: existing, after: redirect },
      TRACKED,
    );

    return redirect;
  });

const remove = writes(PERMISSIONS.manage)
  .route({ summary: 'Deletes a redirect: its old address opens nothing again' })
  .input(z.object({ id: Id }))
  .output(Removed)
  .handler(async ({ input, context: { tx, member } }) => {
    const existing = await openRedirect(tx, input.id);

    await openWebsite(tx, member, existing.websiteId);
    await tx.delete(redirects).where(eq(redirects.id, input.id));
    await recordActivity(tx, member, [{ ...objectOf(existing), action: 'deleted' }]);

    return { id: input.id };
  });

export const redirectProcedures = { list, get, create, update, remove };
