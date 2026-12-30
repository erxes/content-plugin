import {
  type AnyProcedure,
  call,
  isProcedure,
  ORPCError,
  resolveContractProcedures,
} from '@orpc/server';
import { describe, expect, it, vi } from 'vite-plus/test';
import { z } from 'zod';
import type * as CoreModule from '#/core.ts';
import { router } from '#/router.ts';
import { ALL_PERMISSIONS, clientAs, newOrg } from '#/test/clients.ts';

// Core's portals, which `websites.portals` lists with no website named, and its team, which
// `reviews.editors` reads, and its files: none.
vi.mock('#/core.ts', async (importOriginal) => {
  const { portalsStandIn } = await import('#/test/portals.ts');

  const users = {
    list: async () => ({ data: [], pageInfo: { hasNextPage: false, endCursor: null } }),
  };

  const files = { list: async () => ({ data: [] }) };

  return {
    ...(await importOriginal<typeof CoreModule>()),
    core: { forOrg: () => ({ portals: portalsStandIn, users, files }) },
  };
});

const procedures: [string, AnyProcedure][] = [];

await resolveContractProcedures({ router, path: [] }, ({ contract, path }) => {
  if (isProcedure(contract)) procedures.push([path.join('.'), contract]);
});

/** An id no record has. */
const MISSING = 'missing-0000';

const Json = z.object({
  type: z.union([z.string(), z.array(z.string())]).optional(),
  enum: z.array(z.unknown()).optional(),
  const: z.unknown().optional(),
  anyOf: z.array(z.unknown()).optional(),
  oneOf: z.array(z.unknown()).optional(),
  format: z.string().optional(),
  minLength: z.number().optional(),
  minimum: z.number().optional(),
  minItems: z.number().optional(),
  items: z.unknown().optional(),
  properties: z.record(z.string(), z.unknown()).optional(),
  required: z.array(z.string()).optional(),
});

const textFor = (name: string, schema: z.infer<typeof Json>) => {
  if (schema.format === 'date-time' || schema.format === 'date') return new Date().toISOString();

  if (schema.format === 'email') return 'someone@example.com';

  if (schema.format === 'uri' || schema.format === 'url') return 'https://example.com';

  if (/id$/iu.test(name)) return MISSING;

  return 'x'.repeat(Math.max(1, schema.minLength ?? 1));
};

/**
 * The smallest input the JSON schema takes: required fields only, ids naming nothing, and
 * `websiteId` set to `websiteId` so the call reaches past the website check.
 */
const sample = (raw: unknown, name: string, websiteId: string): unknown => {
  const schema = Json.parse(raw ?? {});

  const [choice] = (schema.anyOf ?? schema.oneOf ?? []).filter(
    (option) => Json.parse(option).type !== 'null',
  );

  if (choice) return sample(choice, name, websiteId);

  if ('const' in schema) return schema.const;

  if (schema.enum) return schema.enum[0];

  const type = Array.isArray(schema.type) ? schema.type.find((t) => t !== 'null') : schema.type;

  switch (type) {
    case 'object':
      return Object.fromEntries(
        (schema.required ?? []).map((key) => [
          key,
          key === 'websiteId' ? websiteId : sample(schema.properties?.[key], key, websiteId),
        ]),
      );
    case 'array':
      return Array.from({ length: schema.minItems ?? 0 }, () =>
        sample(schema.items, name, websiteId),
      );
    case 'string':
      return textFor(name, schema);
    case 'number':
    case 'integer':
      return Math.max(1, schema.minimum ?? 1);
    case 'boolean':
      return false;
    default:
      return undefined;
  }
};

const inputOf = (procedure: AnyProcedure, websiteId: string) => {
  const schema: unknown = procedure['~orpc'].inputSchema;

  if (!(schema instanceof z.ZodType)) return undefined;

  return sample(
    z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }),
    'input',
    websiteId,
  );
};

/** Whatever the call answers, as the HTTP status a caller sees. */
const statusOf = async (run: () => Promise<unknown>) => {
  try {
    await run();

    return 200;
  } catch (error) {
    if (error instanceof ORPCError) return error.status;

    throw error;
  }
};

const memberOf = (orgId: string) => ({
  userId: 'admin',
  orgId,
  role: 'owner',
  permissions: ALL_PERMISSIONS,
  can: () => true,
  tier: 'pro' as const,
  access: 'full' as const,
  canChange: () => true,
});

describe('every procedure, given input that names nothing', () => {
  it.each(procedures)('%s answers a 4xx, never a 500', async (_path, procedure) => {
    const orgId = newOrg();
    const site = await clientAs(orgId, { userId: 'admin' }).websites.create({ name: 'Blog' });
    const context = { member: memberOf(orgId) };

    const answers = {
      empty: await statusOf(() => call(procedure, {}, { context })),
      wrongTypes: await statusOf(() => call(procedure, { id: 7, websiteId: [] }, { context })),
      noWebsite: await statusOf(() => call(procedure, inputOf(procedure, MISSING), { context })),
      ownWebsite: await statusOf(() => call(procedure, inputOf(procedure, site.id), { context })),
    };

    expect(Object.entries(answers).filter(([, status]) => status >= 500)).toEqual([]);
  });
});
