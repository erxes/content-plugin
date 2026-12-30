import type * as CoreModule from '#/core.ts';
import { portalsStandIn } from './portals.ts';

/** Core's files in a test: what `files.list` answers, by id. */
export const stored = new Map<string, { actorId: string; contentType: string }>();

const list = async ({ ids }: { ids: string }) => ({
  data: ids.split(',').flatMap((id) => {
    const file = stored.get(id);

    return file
      ? [
          {
            id,
            name: `${id}.jpg`,
            contentType: file.contentType,
            size: 2_000_000,
            status: 'ready',
            actorType: 'user',
            actorId: file.actorId,
            createdAt: '2026-05-01T00:00:00.000Z',
            url: `/core/v1/files/${id}/download`,
          },
        ]
      : [];
  }),
});

/** `#/core.ts` with core's files played by `stored`, for a test's `vi.mock('#/core.ts', …)`. */
export const coreWithFiles = async (original: () => Promise<typeof CoreModule>) => ({
  ...(await original()),
  core: { forOrg: () => ({ portals: portalsStandIn, files: { list } }) },
});

export const store = (id: string, actorId = 'ann', contentType = 'image/jpeg') => {
  stored.set(id, { actorId, contentType });

  return { url: `/core/v1/files/${id}/download`, name: `${id}.jpg`, type: contentType };
};
