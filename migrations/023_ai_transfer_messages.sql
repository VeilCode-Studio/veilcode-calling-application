-- AI call insights: a transcript and structured summary derived from one recording.
-- Insights are deleted with their recording, so they never outlive the audio's retention.
CREATE TABLE IF NOT EXISTS veilcall_recording_insights (
  recording_sid text PRIMARY KEY REFERENCES veilcall_recordings(recording_sid),
  status text NOT NULL CHECK (status IN ('processing','ready','failed')),
  transcript text NOT NULL DEFAULT '' CHECK (char_length(transcript) <= 200000),
  summary text NOT NULL DEFAULT '' CHECK (char_length(summary) <= 4000),
  outcome text NOT NULL DEFAULT '' CHECK (char_length(outcome) <= 40),
  action_items jsonb NOT NULL DEFAULT '[]'::jsonb,
  callback_requested boolean NOT NULL DEFAULT false,
  model text NOT NULL DEFAULT '' CHECK (char_length(model) <= 120),
  error text NOT NULL DEFAULT '' CHECK (char_length(error) <= 300),
  lease_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Cold transfer audit on the original call.
ALTER TABLE veilcall_calls ADD COLUMN IF NOT EXISTS transferred_to text
  CHECK (transferred_to IS NULL OR transferred_to ~ '^\+[1-9][0-9]{1,14}$');
ALTER TABLE veilcall_calls ADD COLUMN IF NOT EXISTS transferred_at timestamptz;

-- Text messages sent from and received on the workspace's numbers.
CREATE TABLE IF NOT EXISTS veilcall_messages (
  message_sid text PRIMARY KEY CHECK (message_sid ~ '^(SM|MM)[0-9a-fA-F]{32}$'),
  operator_id text NOT NULL,
  direction text NOT NULL CHECK (direction IN ('inbound','outbound')),
  peer_number text NOT NULL CHECK (peer_number ~ '^\+[1-9][0-9]{1,14}$'),
  business_number text NOT NULL CHECK (business_number ~ '^\+[1-9][0-9]{1,14}$'),
  body text NOT NULL DEFAULT '' CHECK (char_length(body) <= 1600),
  status text NOT NULL DEFAULT 'queued' CHECK (char_length(status) <= 30),
  error_code text CHECK (error_code IS NULL OR char_length(error_code) <= 20),
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS veilcall_messages_thread_idx ON veilcall_messages (operator_id, peer_number, created_at DESC);
CREATE INDEX IF NOT EXISTS veilcall_messages_recent_idx ON veilcall_messages (operator_id, created_at DESC);
