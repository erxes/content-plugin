import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Client } from 'pg';
import { afterAll } from 'vite-plus/test';

// Runs before each test file: a throwaway database owned by a role without
// BYPASSRLS, like the plugin role core creates, migrated from drizzle/.
const adminUrl = process.env.DATA_TEST_URL;

if (!adminUrl) {
  throw new Error(
    'Set DATA_TEST_URL to a Postgres superuser, e.g. postgres://postgres:postgres@127.0.0.1:5432/postgres',
  );
}

const ROLE = 'content_test';
const database = `content_test_${randomBytes(4).toString('hex')}`;

// Core's tenant functions, which plugin migrations call, and stand-ins for its
// event function, which record what the plugin published.
const CORE_FUNCTIONS = readFileSync(new URL('./core-functions.sql', import.meta.url), 'utf8');
const CORE_STAND_INS = readFileSync(new URL('./core-stand-ins.sql', import.meta.url), 'utf8');

const urlOf = (name: string, role?: string) => {
  const url = new URL(adminUrl);

  url.pathname = `/${name}`;

  if (role) {
    url.username = role;
    url.password = role;
  }

  return url.toString();
};

const run = async (url: string, statement: string) => {
  const client = new Client({ connectionString: url });

  await client.connect();

  try {
    await client.query(statement);
  } finally {
    await client.end();
  }
};

await run(
  adminUrl,
  `DO $$ BEGIN CREATE ROLE ${ROLE} LOGIN NOBYPASSRLS PASSWORD '${ROLE}';
   EXCEPTION WHEN duplicate_object OR unique_violation THEN NULL; END $$`,
);

// Core's role for plugins' views (the manifest's `relations`), which migrations grant to.
await run(
  adminUrl,
  `DO $$ BEGIN CREATE ROLE erxes_core_reader NOLOGIN NOBYPASSRLS;
   EXCEPTION WHEN duplicate_object OR unique_violation THEN NULL; END $$`,
);

await run(adminUrl, `CREATE DATABASE ${database} OWNER ${ROLE}`);

await run(urlOf(database), CORE_FUNCTIONS);

await run(
  urlOf(database),
  `${CORE_STAND_INS}
   GRANT SELECT, INSERT ON test_core_events TO ${ROLE};
   GRANT SELECT ON test_core_jobs TO ${ROLE};
   GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO ${ROLE};`,
);

process.env.DATA_URL = urlOf(database, ROLE);

const { runMigrations } = await import('#/db/migrate.ts');

await runMigrations();

afterAll(async () => {
  const { pool } = await import('#/db/client.ts');

  await pool.end();
  await run(adminUrl, `DROP DATABASE IF EXISTS ${database} WITH (FORCE)`);
});
