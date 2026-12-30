import type { DeliveredEvent } from '@erxes/plugin-sdk';

/** An event as core delivers it to `/api/events`. */
export const delivered = (
  orgId: string,
  type: string,
  subjectId: string,
  payload: Record<string, unknown> = {},
): DeliveredEvent => {
  const now = new Date().toISOString();

  return {
    id: `event-${type}`,
    type,
    organizationId: orgId,
    createdAt: now,
    data: {
      id: `event-${type}`,
      source: 'core',
      type,
      version: 1,
      payload,
      summary: null,
      link: null,
      occurredAt: now,
      createdAt: now,
      subjectType: 'customer',
      subjectId,
      entityType: null,
      entityId: null,
      actorType: 'system',
      actorId: null,
    },
  };
};
