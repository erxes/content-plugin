import { describe, expect, it } from 'vite-plus/test';
import { ALL_PERMISSIONS, clientAs, newOrg } from '#/test/clients.ts';

describe('me', () => {
  it('lists the content actions the member holds; owners hold all', async () => {
    const orgId = newOrg();

    const viewer = clientAs(orgId, {
      userId: 'viewer',
      permissions: ['content.post.view', 'core.users.view'],
    });

    await expect(viewer.me()).resolves.toEqual({
      userId: 'viewer',
      role: 'member',
      readOnly: false,
      permissions: ['content.post.view'],
    });
    await expect(clientAs(orgId, { role: 'owner', permissions: [] }).me()).resolves.toMatchObject({
      permissions: ALL_PERMISSIONS,
    });
  });
});
