CREATE TABLE IF NOT EXISTS veilcall_service_health (
  name text PRIMARY KEY,
  last_success_at timestamptz,
  last_failure_at timestamptz
);
CREATE TABLE IF NOT EXISTS veilcall_webhook_failures (
  mode text NOT NULL CHECK(mode IN ('test','live')),
  event_id text NOT NULL,
  event_type text NOT NULL,
  last_failure_at timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 1,
  PRIMARY KEY(mode,event_id)
);
CREATE TABLE IF NOT EXISTS veilcall_owner_alert_preferences (
  operator_id text PRIMARY KEY,
  email_enabled boolean NOT NULL DEFAULT false,
  balance_threshold_cents integer NOT NULL DEFAULT 500 CHECK(balance_threshold_cents BETWEEN 100 AND 100000),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS veilcall_owner_alert_delivery (
  operator_id text PRIMARY KEY,
  signature text NOT NULL,
  revision integer NOT NULL DEFAULT 1,
  status text NOT NULL CHECK(status IN ('quiet','pending','sent','failed')),
  payload jsonb,
  attempts integer NOT NULL DEFAULT 0,
  first_attempt_at timestamptz,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  lease_token uuid,
  lease_until timestamptz,
  last_sent_at timestamptz,
  provider_id text,
  error_code text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
