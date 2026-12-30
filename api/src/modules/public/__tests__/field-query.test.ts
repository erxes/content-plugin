import type * as Sdk from '@erxes/plugin-sdk';
import { describe, expect, it, vi } from 'vite-plus/test';
import type * as CoreModule from '#/core.ts';
import { z } from 'zod';
import { portalApi, siteOnPortal } from '#/test/portal-api.ts';

vi.mock('#/core.ts', async (importOriginal) => {
  const { portalsStandIn } = await import('#/test/portals.ts');

  return {
    ...(await importOriginal<typeof CoreModule>()),
    core: { forOrg: () => ({ portals: portalsStandIn }) },
  };
});

vi.mock('@erxes/plugin-sdk', async (importOriginal) =>
  (await import('#/test/portals.ts')).sdkStandIn(await importOriginal<typeof Sdk>()),
);

const call = portalApi();

const setup = async () => {
  const { admin, site, token } = await siteOnPortal();

  const group = await admin.fieldGroups.create({
    websiteId: site.id,
    label: 'Job',
    code: 'job',
    rules: [[{ param: 'postType', operator: 'is', value: 'post' }]],
    fields: [
      { label: 'City', code: 'city', type: 'text' },
      { label: 'Salary', code: 'salary', type: 'number' },
      { label: 'Skills', code: 'skills', type: 'multiselect', options: ['js', 'sql'] },
      { label: 'Related', code: 'related', type: 'posts' },
      {
        label: 'Steps',
        code: 'steps',
        type: 'repeater',
        fields: [
          { label: 'Name', code: 'name', type: 'text' },
          { label: 'Days', code: 'days', type: 'number' },
        ],
      },
    ],
  });

  const idOf = (code: string) => {
    const field = group.fields.find((each) => each.code === code);

    if (!field) throw new Error(`no field ${code}`);

    return field.id;
  };

  const job = (title: string, values: Record<string, unknown>) =>
    admin.posts.create({
      websiteId: site.id,
      title,
      status: 'published',
      customFieldsData: Object.entries(values).map(([code, value]) => ({
        field: idOf(code),
        value,
      })),
    });

  const titles = async (query: string) => {
    const { status, body } = await call(token, `/posts?${query}`);

    expect(status).toBe(200);

    return z
      .object({ posts: z.array(z.object({ title: z.string() })) })
      .parse(body)
      .posts.map((post) => post.title);
  };

  return { admin, site, token, group, job, titles };
};

describe('custom fields on the website API', () => {
  it('finds posts by what their fields hold', async () => {
    const { token, job, titles } = await setup();

    await job('Cook', { city: 'Darkhan', salary: 100 });
    await job('Coder', { city: 'Erdenet', salary: 200, skills: ['js', 'sql'] });
    await job('Clerk', { city: 'Khovd', salary: 200 });

    await expect(titles('fields[job][city]=Darkhan')).resolves.toEqual(['Cook']);
    await expect(titles('fields[job][skills]=sql')).resolves.toEqual(['Coder']);
    await expect(titles('fields[job][salary]=200&fields[job][city]=Khovd')).resolves.toEqual([
      'Clerk',
    ]);

    const either = await titles('fields[job][city][]=Darkhan&fields[job][city][]=Erdenet');

    expect(either.toSorted()).toEqual(['Coder', 'Cook']);
    await expect(call(token, '/posts?fields[job][nothing]=1')).resolves.toMatchObject({
      status: 400,
    });
  });

  it("answers a repeater's rows by code, and linked posts by id in their order", async () => {
    const { token, group, job, titles } = await setup();
    const first = await job('First', {});
    const second = await job('Second', {});
    const [name, days] = group.fields.find((field) => field.code === 'steps')?.fields ?? [];

    if (!name || !days) throw new Error('the repeater lost its fields');

    const post = await job('Parent', {
      related: [second.id, first.id],
      steps: [{ [name.id]: 'Apply', [days.id]: 2 }, { [name.id]: 'Interview' }],
    });

    await expect(call(token, `/posts/${post.id}`)).resolves.toMatchObject({
      body: {
        customFieldsMap: {
          job: {
            related: [second.id, first.id],
            steps: [
              { name: 'Apply', days: 2 },
              { name: 'Interview', days: null },
            ],
          },
        },
      },
    });
    await expect(titles(`ids=${second.id},${first.id}`)).resolves.toEqual(['Second', 'First']);
  });
});
