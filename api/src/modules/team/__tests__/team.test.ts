import type { PluginMember } from '@erxes/plugin-sdk';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { PERMISSIONS as P } from '#/core.ts';
import { withContentRights } from '#/modules/team/rights.ts';
import { ALL_PERMISSIONS, clientAs, newOrg } from '#/test/clients.ts';
import type { Team } from '#/test/team.ts';

// Content's own roles: each organisation starts with the newsroom's, made once from what core's
// roles gave each member. An assigned content role then decides what the member may do.

const team = vi.hoisted((): Team => ({ members: [], sent: [] }));

vi.mock('#/core.ts', async (importOriginal) =>
  (await import('#/test/team.ts')).coreWithTeam(importOriginal, team),
);

beforeEach(() => {
  team.sent = [];
  team.members = [];
});

/** A member as core's session token has them: core's role and the actions it grants. */
const memberOf = (
  orgId: string,
  userId: string,
  { role = 'member', permissions = [] as string[] } = {},
): PluginMember => ({
  userId,
  orgId,
  role,
  permissions,
  can: (action) => role === 'owner' || permissions.includes(action),
  tier: 'pro',
  access: 'full',
  saas: false,
  bundles: [],
  canChange: () => true,
});

const KEYS = ['writer_review', 'writer_direct', 'editor', 'ad_manager', 'admin'];

describe('roles', () => {
  it("starts with the newsroom's roles; Admin holds everything and can't change", async () => {
    const admin = clientAs(newOrg());
    const { roles, actions } = await admin.roles.list({});

    expect(roles.map((role) => role.key)).toEqual(KEYS);
    expect(roles.find((role) => role.key === 'admin')?.permissions).toEqual(actions);
    expect(actions).toContain(P.team);
    expect(actions).not.toContain(P.allLanguages);

    const adminRole = roles.find((role) => role.key === 'admin');

    await expect(
      admin.roles.update({ id: adminRole?.id ?? '', permissions: [P.view] }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('changes a role for everyone at once, and keeps a ready-made one named', async () => {
    const admin = clientAs(newOrg());
    const { roles } = await admin.roles.list({});
    const writer = roles.find((role) => role.key === 'writer_review');

    const saved = await admin.roles.update({
      id: writer?.id ?? '',
      name: 'Intern',
      permissions: [P.view, P.submit, P.edit, P.delete],
    });

    expect(saved).toMatchObject({
      name: 'Writer · needs approval',
      permissions: [P.view, P.submit, P.edit, P.delete],
    });
  });

  it('adds a role on the right, and removes it once no member has it', async () => {
    const admin = clientAs(newOrg());
    const desk = await admin.roles.create({ name: 'Desk chief', permissions: [P.view, P.approve] });

    expect((await admin.roles.list({})).roles.at(-1)).toMatchObject({
      name: 'Desk chief',
      key: null,
    });

    await admin.team.set({ userId: 'ann', roleId: desk.id });
    await expect(admin.roles.remove({ id: desk.id })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });

    await admin.team.set({ userId: 'ann', roleId: null });
    await admin.roles.remove({ id: desk.id });

    const editor = (await admin.roles.list({})).roles.find((role) => role.key === 'editor');

    expect((await admin.roles.list({})).roles.map((role) => role.name)).not.toContain('Desk chief');
    await expect(admin.roles.remove({ id: editor?.id ?? '' })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
  });
});

describe('members', () => {
  it('gives a member a role and languages, and takes it away', async () => {
    const admin = clientAs(newOrg());
    const { roles } = await admin.roles.list({});
    const editor = roles.find((role) => role.key === 'editor')?.id ?? '';

    await admin.team.set({ userId: 'ann', roleId: editor, languages: ['mn', 'en', 'mn'] });
    await expect(admin.team.list({})).resolves.toEqual([
      { userId: 'ann', roleId: editor, languages: ['mn', 'en'] },
    ]);

    await admin.team.set({ userId: 'ann', roleId: null });
    await expect(admin.team.list({})).resolves.toEqual([]);
  });

  it('keeps the members page from members without the right, and from locking yourself out', async () => {
    const orgId = newOrg();
    const editor = clientAs(orgId, { userId: 'ed', permissions: [P.view, P.approve] });

    await expect(editor.team.list({})).rejects.toMatchObject({ code: 'FORBIDDEN' });

    const admin = clientAs(orgId, { userId: 'ann' });
    const { roles } = await admin.roles.list({});

    await expect(
      admin.team.set({ userId: 'ann', roleId: roles[0]?.id ?? '' }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });
});

describe("a member's rights", () => {
  it('lets a new core admin view content after the team is made, until assigned a role', async () => {
    const orgId = newOrg();
    const owner = clientAs(orgId, { role: 'owner' });
    const { id } = await owner.websites.create({ name: 'News' });
    const { roles } = await owner.roles.list({});
    const admin = memberOf(orgId, 'chief', { role: 'admin', permissions: ALL_PERMISSIONS });
    const viewer = clientAs(orgId, await withContentRights(admin));

    await expect(viewer.me()).resolves.toMatchObject({ permissions: [P.view, P.allLanguages] });
    await expect(viewer.websites.list()).resolves.toMatchObject([{ id, canOpen: true }]);
    await expect(viewer.posts.list({ websiteId: id })).resolves.toMatchObject({ posts: [] });
    await expect(viewer.websites.create({ name: 'Other' })).rejects.toMatchObject({ status: 403 });

    const writer = roles.find((role) => role.key === 'writer_review');

    await owner.team.set({ userId: 'chief', roleId: writer?.id ?? '', languages: ['mn'] });
    await expect(clientAs(orgId, await withContentRights(admin)).me()).resolves.toMatchObject({
      permissions: [P.view, P.submit, P.edit, 'content.language.mn'],
    });
  });

  it('limits unassigned admins to view and language permissions from their session', async () => {
    const orgId = newOrg();

    const asAdmin = async (permissions: string[]) => {
      const session = memberOf(orgId, 'chief', { role: 'admin', permissions });

      return clientAs(orgId, await withContentRights(session));
    };

    const viewer = await asAdmin([P.view, 'content.language.mn', P.manage]);

    await expect(viewer.me()).resolves.toMatchObject({
      permissions: [P.view, 'content.language.mn'],
    });
    await expect((await asAdmin([P.manage])).websites.list()).rejects.toMatchObject({
      status: 403,
    });

    const demoted = memberOf(orgId, 'chief', { permissions: ALL_PERMISSIONS });
    const member = clientAs(orgId, await withContentRights(demoted));

    await expect(member.websites.list()).rejects.toMatchObject({ status: 403 });
  });

  it("makes the team once from core's roles, then grants what the content role does", async () => {
    const orgId = newOrg();

    team.members = [
      { id: 'boss', role: 'owner', permissions: [] },
      { id: 'chief', role: 'admin', permissions: ALL_PERMISSIONS },
      {
        id: 'ed',
        role: 'member',
        permissions: [P.view, P.publish, P.edit, P.approve, P.allAuthors, P.allLanguages],
      },
      { id: 'wr', role: 'member', permissions: [P.view, P.submit, P.edit, 'content.language.mn'] },
      { id: 'ads', role: 'member', permissions: [P.view, P.banners] },
      { id: 'nobody', role: 'member', permissions: [] },
    ];

    const editor = await withContentRights(memberOf(orgId, 'ed', { permissions: [P.view] }));

    expect(editor.can(P.approve)).toBe(true);
    expect(editor.can(P.allLanguages)).toBe(true);
    expect(editor.can(P.manage)).toBe(false);
    // Editors read the reports, as they did when reports came with everyone's posts; writers don't.
    expect(editor.can(P.reports)).toBe(true);
    expect(
      (await withContentRights(memberOf(orgId, 'wr', { permissions: [P.view] }))).can(P.reports),
    ).toBe(false);

    const admin = clientAs(orgId);
    const { roles } = await admin.roles.list({});
    const keyOf = new Map(roles.map((role) => [role.id, role.key]));

    const seated = (await admin.team.list({})).map((member) => ({
      userId: member.userId,
      key: keyOf.get(member.roleId),
      languages: member.languages,
    }));

    expect(seated.toSorted((a, b) => a.userId.localeCompare(b.userId))).toEqual([
      { userId: 'ads', key: 'ad_manager', languages: [] },
      { userId: 'chief', key: 'admin', languages: [] },
      { userId: 'ed', key: 'editor', languages: [] },
      { userId: 'wr', key: 'writer_review', languages: ['mn'] },
    ]);

    // Core's roles no longer count: a writer given full rights in core still only writes in mn.
    const writer = await withContentRights(memberOf(orgId, 'wr', { permissions: ALL_PERMISSIONS }));

    expect(writer.can(P.submit)).toBe(true);
    expect(writer.can(P.publish)).toBe(false);
    expect(writer.can('content.language.mn')).toBe(true);
    expect(writer.can(P.allLanguages)).toBe(false);

    // Without a content role, nothing; an owner, everything.
    expect(
      (await withContentRights(memberOf(orgId, 'nobody', { permissions: ALL_PERMISSIONS })))
        .permissions,
    ).toEqual([]);
    expect((await withContentRights(memberOf(orgId, 'boss', { role: 'owner' }))).can(P.team)).toBe(
      true,
    );
  });

  it("brings core's roles over even when an owner opens the team first", async () => {
    const orgId = newOrg();

    team.members = [
      { id: 'boss', role: 'owner', permissions: [] },
      { id: 'ed', role: 'member', permissions: [P.view, P.edit, P.approve, P.allAuthors] },
    ];

    // The owner's first request, then the Roles page, before any member's request.
    await withContentRights(memberOf(orgId, 'boss', { role: 'owner' }));
    await clientAs(orgId).roles.list({});

    const editor = await withContentRights(memberOf(orgId, 'ed', { permissions: [P.view] }));

    expect(editor.can(P.approve)).toBe(true);
  });
});
