ALTER TABLE veilcall_calls ADD COLUMN IF NOT EXISTS direction text NOT NULL DEFAULT 'outbound'
  CHECK (direction IN ('inbound','outbound'));
