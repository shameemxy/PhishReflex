CREATE TABLE IF NOT EXISTS users (
    username   text PRIMARY KEY CHECK (username = lower(username) AND length(username) BETWEEN 1 AND 254),
    -- Argon2 hashes only, so a plaintext password can never be stored.
    password   text NOT NULL CHECK (password LIKE '$argon2%'),
    role       text NOT NULL DEFAULT 'employee' CHECK (role IN ('admin', 'employee')),
    -- May go below zero: falling for a trap costs points.
    score      integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS emails (
    id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    recipient        text NOT NULL REFERENCES users (username) ON DELETE CASCADE,
    subject          text NOT NULL,
    original_body    text NOT NULL,
    mutated_body     text NOT NULL,
    trap_explanation text,
    is_resolved      boolean NOT NULL DEFAULT false,
    created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS activity_logs (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username      text NOT NULL REFERENCES users (username) ON DELETE CASCADE,
    action        text NOT NULL,
    points_change integer NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS users_role_score_idx ON users (role, score DESC);
CREATE INDEX IF NOT EXISTS emails_recipient_idx ON emails (recipient, id DESC);
CREATE INDEX IF NOT EXISTS activity_logs_username_idx ON activity_logs (username, created_at, id);
