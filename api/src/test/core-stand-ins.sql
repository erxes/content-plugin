-- Tests only: a stand-in for core's job queue (core_enqueue_job), recording what the plugin
-- queued, one per dedupe key as core keeps them (jobsOf in test/clients.ts).
CREATE TABLE test_core_jobs (
  id serial PRIMARY KEY, org_id text, name text, payload jsonb, run_at timestamptz,
  dedupe_key text UNIQUE
);
SELECT core_enable_tenant_rls('test_core_jobs');
CREATE OR REPLACE FUNCTION core_enqueue_job(
  p_org_id text, p_name text, p_payload jsonb DEFAULT '{}'::jsonb,
  p_run_at timestamptz DEFAULT NULL, p_dedupe_key text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  INSERT INTO test_core_jobs (org_id, name, payload, run_at, dedupe_key)
  VALUES (p_org_id, p_name, p_payload, p_run_at, p_dedupe_key)
  ON CONFLICT (dedupe_key) DO NOTHING;
  RETURN gen_random_uuid();
END $$;
-- Tests only: a stand-in for core's event function. It records what
-- the plugin sent, for tests to read (eventsOf in test/clients.ts).
CREATE TABLE test_core_events (
  id serial PRIMARY KEY, org_id text, type text, payload jsonb, subject_type text,
  subject_id text, summary text, link text, notify jsonb, dedupe_key text, actor_user_id text,
  entity_type text, entity_id text, UNIQUE (org_id, dedupe_key)
);
-- Tests read it in withOrg, as the plugin reads its own tables; the function writes
-- it as its owner, as core's does.
SELECT core_enable_tenant_rls('test_core_events');
CREATE OR REPLACE FUNCTION core_publish_event(
  p_org_id text, p_source text, p_type text, p_payload jsonb DEFAULT '{}'::jsonb,
  p_subject_type text DEFAULT NULL, p_subject_id text DEFAULT NULL, p_summary text DEFAULT NULL,
  p_link text DEFAULT NULL, p_notify jsonb DEFAULT NULL, p_dedupe_key text DEFAULT NULL,
  p_actor_user_id text DEFAULT NULL, p_entity_type text DEFAULT NULL, p_entity_id text DEFAULT NULL
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF p_type NOT LIKE p_source || '.%' THEN
    RAISE EXCEPTION 'core_publish_event: the type must start with "%."', p_source;
  END IF;
  INSERT INTO test_core_events (org_id, type, payload, subject_type, subject_id, summary, link, notify, dedupe_key, actor_user_id, entity_type, entity_id)
  VALUES (p_org_id, p_type, p_payload, p_subject_type, p_subject_id, p_summary, p_link, p_notify, p_dedupe_key, p_actor_user_id, p_entity_type, p_entity_id)
  ON CONFLICT (org_id, dedupe_key) DO NOTHING;
  RETURN md5(random()::text);
END $$;
-- Tests only: a stand-in for core's live signal, refusing what core refuses and sending nothing.
CREATE OR REPLACE FUNCTION core_live_signal(
  p_org_id text, p_plugin text, p_topic text, p_user_ids text[] DEFAULT NULL
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF p_plugin !~ '^[a-z][a-z0-9_]{0,39}$' OR p_topic !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$' THEN
    RAISE EXCEPTION 'core_live_signal: invalid plugin or topic';
  END IF;
END $$;
-- Tests only: core installs pg_trgm, which search's indexes on posts use (plugins may not
-- create extensions).
CREATE EXTENSION IF NOT EXISTS pg_trgm;
