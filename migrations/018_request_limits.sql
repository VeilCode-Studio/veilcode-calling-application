CREATE TABLE IF NOT EXISTS veilcall_request_limits (
  operator_id text NOT NULL,
  action text NOT NULL CHECK(char_length(action) BETWEEN 1 AND 60),
  window_start timestamptz NOT NULL,
  attempts integer NOT NULL CHECK(attempts>0),
  PRIMARY KEY(operator_id,action)
);
CREATE INDEX IF NOT EXISTS veilcall_request_limits_expiry ON veilcall_request_limits(window_start);
