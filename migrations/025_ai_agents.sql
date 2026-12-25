-- AI agents: an editable draft plus numbered, immutable published versions.
-- Live calls only ever use a published version.
CREATE TABLE IF NOT EXISTS veilcall_ai_agents (
  id uuid PRIMARY KEY,
  operator_id text NOT NULL,
  draft jsonb NOT NULL CHECK (pg_column_size(draft) <= 200000),
  revision integer NOT NULL DEFAULT 1,
  published_version integer,
  answer_mode text NOT NULL DEFAULT 'off' CHECK (answer_mode IN ('off','missed','always')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (answer_mode='off' OR published_version IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS veilcall_ai_agents_owner_idx ON veilcall_ai_agents (operator_id, created_at);
-- At most one agent per workspace answers the phone.
CREATE UNIQUE INDEX IF NOT EXISTS veilcall_ai_agents_answering_idx ON veilcall_ai_agents (operator_id) WHERE answer_mode<>'off';

CREATE TABLE IF NOT EXISTS veilcall_ai_agent_versions (
  agent_id uuid NOT NULL REFERENCES veilcall_ai_agents(id) ON DELETE CASCADE,
  version integer NOT NULL,
  config jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (agent_id, version)
);

-- One row per call the AI answered. Transcripts are removed by the daily
-- retention job after the same number of days as recordings.
CREATE TABLE IF NOT EXISTS veilcall_ai_calls (
  call_sid text PRIMARY KEY REFERENCES veilcall_calls(call_sid),
  operator_id text NOT NULL,
  agent_id uuid REFERENCES veilcall_ai_agents(id) ON DELETE SET NULL,
  agent_name text NOT NULL DEFAULT '',
  agent_version integer NOT NULL,
  config jsonb NOT NULL,
  answer_mode text NOT NULL CHECK (answer_mode IN ('missed','always')),
  token_hash text NOT NULL,
  status text NOT NULL DEFAULT 'connecting' CHECK (status IN ('connecting','active','completed','handoff','failed')),
  transcript jsonb NOT NULL DEFAULT '[]'::jsonb,
  summary text NOT NULL DEFAULT '' CHECK (char_length(summary) <= 4000),
  outcome text NOT NULL DEFAULT '' CHECK (char_length(outcome) <= 40),
  action_items jsonb NOT NULL DEFAULT '[]'::jsonb,
  duration_seconds integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);
CREATE INDEX IF NOT EXISTS veilcall_ai_calls_owner_idx ON veilcall_ai_calls (operator_id, created_at DESC);
