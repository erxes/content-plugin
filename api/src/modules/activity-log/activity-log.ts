import type { PluginMember } from '@erxes/plugin-sdk';
import {
  compileFilter,
  escapeLike,
  type FilterFields,
  FilterParam,
} from '@erxes/plugin-sdk/filter';
import { and, count, desc, eq, ilike, isNull, ne, or } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { activity } from '#/db/schema/activity.ts';
import { reads } from '#/orpc.ts';
import { isOwner, openWebsite } from '../access.ts';
import { Id, Paging } from '../inputs.ts';
import { columnsOf } from '../outputs.ts';
import { visibleEvents } from '../reports/audit.ts';
import { ReportRange, reportScope } from '../reports/scope.ts';
import { namesIn } from './names.ts';

const Activity = createSelectSchema(activity).omit({ orgId: true });

/** What the activity log's filter bar narrows by. */
const ACTIVITY_FIELDS = {
  'subject.objectType': { type: 'select', expr: activity.objectType },
  'subject.action': { type: 'select', expr: activity.action },
  'subject.userId': { type: 'member', expr: activity.userId },
  'subject.at': { type: 'date', expr: activity.at },
} satisfies FilterFields;

/**
 * The website's entries; for members who manage the team, who may do what on it too, and what
 * every website shares: roles, who has them and websites deleted.
 */
const entriesFor = (member: PluginMember, websiteId: string) =>
  isOwner(member) || member.can(PERMISSIONS.team)
    ? or(eq(activity.websiteId, websiteId), isNull(activity.websiteId))
    : and(eq(activity.websiteId, websiteId), ne(activity.objectType, 'member'));

const list = reads(PERMISSIONS.activity)
  .route({
    summary:
      "Everything members, jobs and the website's server did to a website's posts, pages, menus, categories, tags, banners, custom fields, post types and settings, newest first, by search on the name or filter: what, who (`userId` null for no member) and when, with each changed field's value before and after unless it is long. `names` has the names of the records those values point at. Entries about posts are everyone's, in the member's categories and post types; roles and members' access need `team.manage` too",
  })
  .input(
    Paging.extend({
      websiteId: Id,
      search: z.string().trim().max(200).optional(),
      filter: FilterParam.optional(),
    }),
  )
  .output(
    z.object({
      items: z.array(Activity),
      names: z.record(z.string(), z.string()),
      totalCount: z.number(),
    }),
  )
  .handler(async ({ input, context: { tx, member } }) => {
    const website = await openWebsite(tx, member, input.websiteId);
    const scope = await reportScope(tx, member, website.id, ReportRange.parse({}), true);
    const visible = visibleEvents(scope);

    const where = and(
      entriesFor(member, website.id),
      visible ? or(ne(activity.objectType, 'post'), visible) : undefined,
      input.search ? ilike(activity.objectName, `%${escapeLike(input.search)}%`) : undefined,
      compileFilter(ACTIVITY_FIELDS, input.filter, { me: member.userId }),
    );

    const items = await tx
      .select(columnsOf(activity))
      .from(activity)
      .where(where)
      .orderBy(desc(activity.at), desc(activity.id))
      .limit(input.perPage)
      .offset((input.page - 1) * input.perPage);

    const [total] = await tx.select({ value: count() }).from(activity).where(where);

    return { items, names: await namesIn(tx, items), totalCount: total?.value ?? 0 };
  });

export const activityProcedures = { list };
