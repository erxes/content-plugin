import type * as Sdk from '@erxes/plugin-sdk';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { PERMISSIONS as P } from '#/core.ts';
import { inOrder } from '#/sequence.ts';
import { clientAs, newOrg } from '#/test/clients.ts';
import { seatTeam, type Team } from '#/test/team.ts';

// A draft sent to one editor, or taken on by one, is theirs alone: the other editors and admins
// neither see it nor reach it, until the review ends. An owner sees it, and may take it back.

const team = vi.hoisted((): Team => ({ members: [], sent: [] }));

vi.mock('#/core.ts', async (importOriginal) =>
  (await import('#/test/team.ts')).coreWithTeam(importOriginal, team),
);

vi.mock('@erxes/plugin-sdk', async (importOriginal) =>
  (await import('#/test/portals.ts')).sdkStandIn(await importOriginal<typeof Sdk>()),
);

const WRITER = [P.view, P.submit, P.edit, P.allLanguages];
const EDITOR = [P.view, P.publish, P.edit, P.approve, P.allAuthors, P.allLanguages];

beforeEach(() => {
  team.sent = [];
  team.members = [
    { id: 'writer', role: 'member', permissions: WRITER },
    { id: 'editor', role: 'member', permissions: EDITOR },
    { id: 'second', role: 'member', permissions: EDITOR },
    { id: 'boss', role: 'owner', permissions: [] },
  ];
});

const setup = async () => {
  const orgId = newOrg();
  const admin = clientAs(orgId, { userId: 'admin' });
  const writer = clientAs(orgId, { userId: 'writer', permissions: WRITER });
  const editor = clientAs(orgId, { userId: 'editor', permissions: EDITOR });
  const second = clientAs(orgId, { userId: 'second', permissions: EDITOR });
  const site = await admin.websites.create({ name: 'News', kind: 'news' });
  await seatTeam(admin, team);
  const draft = await writer.posts.create({ websiteId: site.id, title: 'Flood in the north' });

  return { orgId, admin, writer, editor, second, site, draft };
};

describe('a draft held for one editor', () => {
  it('hides the post from the other editors until the review ends', async () => {
    const { orgId, admin, writer, editor, second, site, draft } = await setup();
    const boss = clientAs(orgId, { userId: 'boss', role: 'owner' });

    const listed = async (client: typeof editor) =>
      (await client.posts.list({ websiteId: site.id })).posts.map((post) => post.id);

    await writer.reviews.request({ id: draft.id, reviewerId: 'second' });

    await expect(listed(second)).resolves.toEqual([draft.id]);
    await expect(listed(writer)).resolves.toEqual([draft.id]);
    await expect(second.posts.get({ id: draft.id })).resolves.toMatchObject({
      post: { id: draft.id },
    });

    // Every other editor, and admins too: not in their lists, and not to be opened.
    await inOrder([editor, admin], async (other) => {
      await expect(listed(other)).resolves.toEqual([]);
      await expect(other.posts.get({ id: draft.id })).rejects.toMatchObject({
        code: 'NOT_FOUND',
      });
      await expect(other.posts.update({ id: draft.id, title: 'Mine' })).rejects.toMatchObject({
        code: 'NOT_FOUND',
      });
      await expect(
        other.posts.setStatus({ ids: [draft.id], status: 'published' }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
      await expect(other.revisions.list({ postId: draft.id })).rejects.toMatchObject({
        code: 'NOT_FOUND',
      });
    });

    // An owner sees it, to step in for an editor who is away.
    await expect(listed(boss)).resolves.toEqual([draft.id]);

    // Sent back to its writer, it is an ordinary draft again, which every editor sees.
    await second.reviews.sendBack({ id: draft.id, note: 'Add a source' });
    await expect(listed(editor)).resolves.toEqual([draft.id]);
  });

  it('hides a post sent to every editor from the others once one takes it on', async () => {
    const { writer, editor, second, draft } = await setup();

    await writer.reviews.request({ id: draft.id });
    await expect(second.posts.get({ id: draft.id })).resolves.toMatchObject({
      post: { id: draft.id },
    });

    await editor.reviews.accept({ id: draft.id });
    await expect(second.posts.get({ id: draft.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(editor.posts.get({ id: draft.id })).resolves.toMatchObject({
      post: { id: draft.id },
    });

    // Taken back, by the editor who took it on, it is every editor's again.
    await editor.reviews.withdraw({ id: draft.id });
    await expect(second.posts.get({ id: draft.id })).resolves.toMatchObject({
      post: { id: draft.id },
    });
  });

  it('lets an owner take back a post an editor took on, or send it back', async () => {
    const { orgId, writer, editor, second, draft } = await setup();
    const boss = clientAs(orgId, { userId: 'boss', role: 'owner' });

    await writer.reviews.request({ id: draft.id });
    await editor.reviews.accept({ id: draft.id });

    // The editor is away: the owner opens the post and takes it back, for every editor again.
    await expect(boss.posts.get({ id: draft.id })).resolves.toMatchObject({
      post: { id: draft.id },
    });
    await expect(boss.reviews.withdraw({ id: draft.id })).resolves.toMatchObject({
      reviewRequestedAt: null,
      reviewerId: null,
    });
    await expect(second.posts.get({ id: draft.id })).resolves.toMatchObject({
      post: { id: draft.id },
    });

    // Sent to one editor, the owner may send it back with a note in their stead.
    await writer.reviews.request({ id: draft.id, reviewerId: 'editor' });
    await expect(
      boss.reviews.sendBack({ id: draft.id, note: 'Add a source' }),
    ).resolves.toMatchObject({ reviewRequestedAt: null, reviewNote: 'Add a source' });

    // An editor it was not sent to still may not.
    await writer.reviews.request({ id: draft.id, reviewerId: 'editor' });
    await expect(second.reviews.withdraw({ id: draft.id })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });
});
