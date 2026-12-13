CREATE TABLE IF NOT EXISTS veilcall_data_requests (
 id uuid PRIMARY KEY,
 operator_id text NOT NULL,
 kind text NOT NULL CHECK(kind IN ('export','deletion')),
 detail text NOT NULL CHECK(char_length(detail)<=1000),
 status text NOT NULL DEFAULT 'requested' CHECK(status IN ('requested','processing','completed','declined','withdrawn')),
 acknowledgement_version text NOT NULL CHECK(acknowledgement_version='data-assistance-v1'),
 acknowledged_at timestamptz NOT NULL DEFAULT now(),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 completed_confirmed_at timestamptz,
 review_note text NOT NULL DEFAULT '' CHECK(char_length(review_note)<=1200),
 completion_reference text NOT NULL DEFAULT '' CHECK(char_length(completion_reference)<=300),
 created_at timestamptz(3) NOT NULL DEFAULT now(),
 updated_at timestamptz(3) NOT NULL DEFAULT now(),
 CHECK(status<>'completed' OR (completed_confirmed_at IS NOT NULL AND char_length(trim(review_note))>0 AND char_length(trim(completion_reference))>0))
);
CREATE UNIQUE INDEX IF NOT EXISTS veilcall_data_requests_open ON veilcall_data_requests(operator_id,kind) WHERE status IN ('requested','processing');
CREATE INDEX IF NOT EXISTS veilcall_data_requests_owner ON veilcall_data_requests(operator_id,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS veilcall_data_requests_queue ON veilcall_data_requests(status,created_at DESC,id DESC);
CREATE TABLE IF NOT EXISTS veilcall_data_request_audit (
 id uuid PRIMARY KEY,
 request_id uuid NOT NULL REFERENCES veilcall_data_requests(id),
 actor_id text NOT NULL,
 action text NOT NULL,
 note text NOT NULL CHECK(char_length(note)<=1200),
 created_at timestamptz NOT NULL DEFAULT now()
);
