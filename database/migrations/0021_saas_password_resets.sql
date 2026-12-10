ALTER TABLE users
  ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0
  CHECK (session_version >= 0);

CREATE TABLE saas_password_reset_tokens (
  user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX saas_password_reset_tokens_expiry_idx
  ON saas_password_reset_tokens(expires_at)
  WHERE used_at IS NULL;

CREATE TABLE saas_password_reset_limits (
  email_hash TEXT PRIMARY KEY,
  request_count INTEGER NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  blocked_until TIMESTAMPTZ
);
