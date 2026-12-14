-- Promotional credit is separate from purchased balances and refunds.
ALTER TABLE veilcall_prepaid_quotes ADD COLUMN IF NOT EXISTS funding text NOT NULL DEFAULT 'paid' CHECK(funding IN ('paid','trial'));
ALTER TABLE veilcall_call_reservations ADD COLUMN IF NOT EXISTS funding text NOT NULL DEFAULT 'paid' CHECK(funding IN ('paid','trial'));
CREATE TABLE IF NOT EXISTS veilcall_trial_grants (
 account_id uuid PRIMARY KEY REFERENCES veilcall_billing_accounts(id),
 operator_id text NOT NULL UNIQUE,
 email_hash text NOT NULL UNIQUE,
 phone_hash text NOT NULL UNIQUE,
 credit_micro integer NOT NULL DEFAULT 1000000 CHECK(credit_micro=1000000),
 used_micro integer NOT NULL DEFAULT 0 CHECK(used_micro>=0 AND used_micro<=credit_micro),
 held_micro integer NOT NULL DEFAULT 0 CHECK(held_micro>=0 AND used_micro+held_micro<=credit_micro),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '7 days',
 terms_version text NOT NULL DEFAULT 'trial-credit-v1' CHECK(terms_version='trial-credit-v1')
);
CREATE TABLE IF NOT EXISTS veilcall_trial_usage (
 reservation_id uuid PRIMARY KEY REFERENCES veilcall_call_reservations(id),
 account_id uuid NOT NULL REFERENCES veilcall_trial_grants(account_id),
 charge_micro integer NOT NULL CHECK(charge_micro>=0),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS veilcall_service_start_requests (
 operator_id text NOT NULL,
 offer_id uuid NOT NULL REFERENCES veilcall_pilot_offers(id),
 requested_at timestamptz NOT NULL DEFAULT now(),
 request_version text NOT NULL CHECK(request_version='self-service-start-v1'),
 PRIMARY KEY(operator_id,offer_id)
);
CREATE INDEX IF NOT EXISTS veilcall_trial_grants_created ON veilcall_trial_grants(created_at);
