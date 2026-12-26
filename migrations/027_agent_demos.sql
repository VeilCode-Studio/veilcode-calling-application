-- A published agent the owner lets the answering agent offer as a demonstration.
ALTER TABLE veilcall_ai_agents ADD COLUMN IF NOT EXISTS demo boolean NOT NULL DEFAULT false;
ALTER TABLE veilcall_ai_agents DROP CONSTRAINT IF EXISTS veilcall_ai_agents_demo_check;
ALTER TABLE veilcall_ai_agents ADD CONSTRAINT veilcall_ai_agents_demo_check CHECK (NOT demo OR published_version IS NOT NULL);
