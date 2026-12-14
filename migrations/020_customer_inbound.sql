-- No legacy owner call is backfilled, repriced or placed into the paid queue.
CREATE TABLE IF NOT EXISTS veilcall_inbound_costs (
 phone_number text PRIMARY KEY REFERENCES veilcall_caller_identities(phone_number),
 provider_sid text NOT NULL,
 account_sid text NOT NULL,
 floor_micro integer NOT NULL CHECK(floor_micro>0),
 valid boolean NOT NULL DEFAULT false,
 checked_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS veilcall_inbound_rates (
 id uuid PRIMARY KEY,
 operator_id text NOT NULL,
 phone_number text NOT NULL REFERENCES veilcall_caller_identities(phone_number),
 provider_sid text NOT NULL,
 account_sid text NOT NULL,
 offer_id uuid NOT NULL REFERENCES veilcall_pilot_offers(id),
 rate_micro integer NOT NULL CHECK(rate_micro BETWEEN 1000 AND 5000000),
 floor_micro integer NOT NULL CHECK(floor_micro>0 AND rate_micro>=floor_micro),
 terms_version text NOT NULL CHECK(terms_version='incoming-metered-v1'),
 published_by text NOT NULL,
 published_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS veilcall_inbound_controls (
 phone_number text PRIMARY KEY REFERENCES veilcall_caller_identities(phone_number),
 active_rate_id uuid REFERENCES veilcall_inbound_rates(id),
 paused boolean NOT NULL DEFAULT true,
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS veilcall_customer_inbound (
 phone_number text PRIMARY KEY REFERENCES veilcall_caller_identities(phone_number),
 operator_id text NOT NULL,
 rate_id uuid NOT NULL REFERENCES veilcall_inbound_rates(id),
 enabled boolean NOT NULL DEFAULT false,
 accepted_at timestamptz NOT NULL DEFAULT now(),
 acceptance_version text NOT NULL CHECK(acceptance_version='incoming-metered-v1'),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS veilcall_inbound_audit (
 id uuid PRIMARY KEY,
 phone_number text NOT NULL,
 actor_id text NOT NULL,
 action text NOT NULL,
 rate_id uuid REFERENCES veilcall_inbound_rates(id),
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE veilcall_call_reservations ADD COLUMN IF NOT EXISTS direction text NOT NULL DEFAULT 'outbound' CHECK(direction IN ('inbound','outbound'));
ALTER TABLE veilcall_call_reservations ADD COLUMN IF NOT EXISTS inbound_rate_id uuid REFERENCES veilcall_inbound_rates(id);
CREATE INDEX IF NOT EXISTS veilcall_inbound_rates_number ON veilcall_inbound_rates(phone_number,published_at DESC);
