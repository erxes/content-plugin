import { ORPCError } from '@orpc/server';

// One organisation's sites share two of the default ten pool slots per replica.
// Queue briefly before checkout so a burst cannot fill pg's unbounded wait list.
const tenants = new Map<string, { active: number; waiting: Set<() => void> }>();

const busy = () => new ORPCError('TOO_MANY_REQUESTS', { message: 'Portal busy, retry shortly' });

export const portalRead = async <T>(orgId: string, read: () => Promise<T>): Promise<T> => {
  const tenant = tenants.get(orgId) ?? { active: 0, waiting: new Set<() => void>() };
  tenants.set(orgId, tenant);

  if (tenant.active < 2) {
    tenant.active++;
  } else {
    if (tenant.waiting.size >= 12) throw busy();

    await new Promise<void>((resolve, reject) => {
      const resume = () => {
        clearTimeout(timer);
        resolve();
      };

      const timer = setTimeout(() => {
        tenant.waiting.delete(resume);
        reject(busy());
      }, 1500);

      tenant.waiting.add(resume);
    });
  }

  try {
    return await read();
  } finally {
    // Transfer the occupied slot directly so a new arrival cannot jump the queue.
    const next = tenant.waiting.values().next().value;

    if (next) {
      tenant.waiting.delete(next);
      next();
    } else if (--tenant.active === 0) {
      tenants.delete(orgId);
    }
  }
};
