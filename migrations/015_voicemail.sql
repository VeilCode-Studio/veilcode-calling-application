CREATE TABLE IF NOT EXISTS veilcall_inbound_preferences (
  operator_id text PRIMARY KEY,
  voicemail_enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Explicit caller choice is separate from an operator's live-call recording
-- attestation. It can never enable recording of an answered conversation.
CREATE TABLE IF NOT EXISTS veilcall_voicemail_sessions (
  call_sid text PRIMARY KEY REFERENCES veilcall_calls(call_sid),
  offered_at timestamptz NOT NULL DEFAULT now(),
  retention_days integer NOT NULL CHECK (retention_days BETWEEN 1 AND 365),
  consented_at timestamptz,
  consent_version text,
  recording_sid text UNIQUE CHECK (recording_sid ~ '^RE[0-9a-fA-F]{32}$'),
  expires_at timestamptz NOT NULL DEFAULT now()+interval '10 minutes'
);

ALTER TABLE veilcall_recordings ADD COLUMN IF NOT EXISTS kind text NOT NULL
  DEFAULT 'conversation' CHECK (kind IN ('conversation','voicemail'));
