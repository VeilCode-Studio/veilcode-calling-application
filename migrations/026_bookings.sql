-- Bookings and requests taken by an AI agent or added by the owner.
-- Capacity is enforced in src/lib/booking-store.ts under a per-agent lock.
CREATE TABLE IF NOT EXISTS veilcall_bookings (
  id uuid PRIMARY KEY,
  operator_id text NOT NULL,
  agent_id uuid REFERENCES veilcall_ai_agents(id) ON DELETE SET NULL,
  business text NOT NULL DEFAULT '' CHECK (char_length(business) <= 80),
  call_sid text REFERENCES veilcall_calls(call_sid) ON DELETE SET NULL,
  status text NOT NULL CHECK (status IN ('confirmed','requested','cancelled')),
  service text NOT NULL CHECK (char_length(service) BETWEEN 1 AND 80),
  minutes integer NOT NULL CHECK (minutes BETWEEN 5 AND 1440),
  starts_at timestamptz,
  ends_at timestamptz,
  timezone text NOT NULL,
  requested_for text NOT NULL DEFAULT '' CHECK (char_length(requested_for) <= 300),
  customer_name text NOT NULL CHECK (char_length(customer_name) BETWEEN 1 AND 120),
  -- The number to reach the customer on, and the number they called from. Only
  -- the second one proves who is calling when a booking is moved or cancelled.
  phone text NOT NULL DEFAULT '' CHECK (char_length(phone) <= 20),
  caller_phone text NOT NULL DEFAULT '' CHECK (char_length(caller_phone) <= 20),
  details jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (pg_column_size(details) <= 20000),
  source text NOT NULL CHECK (source IN ('ai','manual')),
  demo boolean NOT NULL DEFAULT false,
  request_key text,
  revision integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status<>'confirmed' OR starts_at IS NOT NULL),
  CHECK ((starts_at IS NULL)=(ends_at IS NULL) AND (ends_at IS NULL OR ends_at>starts_at))
);
CREATE INDEX IF NOT EXISTS veilcall_bookings_owner_idx ON veilcall_bookings (operator_id, status, starts_at);
CREATE INDEX IF NOT EXISTS veilcall_bookings_agent_idx ON veilcall_bookings (agent_id, starts_at) WHERE status='confirmed';
CREATE INDEX IF NOT EXISTS veilcall_bookings_caller_idx ON veilcall_bookings (agent_id, caller_phone) WHERE status<>'cancelled';
-- Repeating the same action on the same call cannot book twice.
CREATE UNIQUE INDEX IF NOT EXISTS veilcall_bookings_request_idx ON veilcall_bookings (operator_id, request_key) WHERE request_key IS NOT NULL AND status<>'cancelled';
