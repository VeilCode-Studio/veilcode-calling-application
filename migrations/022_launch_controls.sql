CREATE TABLE IF NOT EXISTS veilcall_launch_controls (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 revision integer NOT NULL DEFAULT 0 CHECK(revision>=0),
 self_service boolean NOT NULL DEFAULT false,
 trials boolean NOT NULL DEFAULT false,
 new_numbers boolean NOT NULL DEFAULT false,
 updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO veilcall_launch_controls(singleton) VALUES(true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS veilcall_launch_audit (
 id uuid PRIMARY KEY,
 actor_id text NOT NULL,
 feature text NOT NULL CHECK(feature IN ('self_service','trials','new_numbers')),
 enabled boolean NOT NULL,
 revision integer NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
