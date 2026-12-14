-- Independent of contacts: deleting or reimporting a contact cannot remove a block.
CREATE TABLE IF NOT EXISTS veilcall_do_not_call (
  operator_id text NOT NULL,
  phone_number text NOT NULL CHECK(phone_number ~ '^\+[1-9][0-9]{7,14}$'),
  reason text NOT NULL CHECK(char_length(reason) BETWEEN 1 AND 300),
  blocked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(operator_id,phone_number)
);
CREATE TABLE IF NOT EXISTS veilcall_do_not_call_audit (
  id uuid PRIMARY KEY,
  operator_id text NOT NULL,
  phone_number text NOT NULL,
  action text NOT NULL CHECK(action IN ('block','unblock')),
  reason text NOT NULL CHECK(char_length(reason) BETWEEN 1 AND 300),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS veilcall_do_not_call_audit_owner ON veilcall_do_not_call_audit(operator_id,created_at DESC);
