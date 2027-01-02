-- AI Space Login Bridge: initial D1 schema.
-- This migration is intentionally NOT bound or deployed yet.
-- Apply only after a D1 database has been created and the OAuth issuer design reviewed.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS aispace_owners (
  owner_id TEXT PRIMARY KEY,
  identity_issuer TEXT NOT NULL,
  identity_subject TEXT NOT NULL,
  display_name TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE(identity_issuer, identity_subject)
);

CREATE TABLE IF NOT EXISTS oauth_clients (
  client_id TEXT PRIMARY KEY,
  client_name TEXT NOT NULL,
  client_uri TEXT,
  redirect_uris_json TEXT NOT NULL,
  grant_types_json TEXT NOT NULL,
  response_types_json TEXT NOT NULL,
  token_endpoint_auth_method TEXT NOT NULL,
  registration_source TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  CHECK (length(client_id) BETWEEN 8 AND 512),
  CHECK (length(client_name) BETWEEN 1 AND 160),
  CHECK (registration_source IN ('dynamic', 'client-metadata-document', 'operator'))
);

CREATE TABLE IF NOT EXISTS oauth_consents (
  owner_id TEXT NOT NULL,
  client_id TEXT NOT NULL,
  scopes_json TEXT NOT NULL,
  purpose TEXT NOT NULL,
  granted_at INTEGER NOT NULL,
  expires_at INTEGER,
  revoked_at INTEGER,
  PRIMARY KEY (owner_id, client_id),
  FOREIGN KEY (owner_id) REFERENCES aispace_owners(owner_id) ON DELETE CASCADE,
  FOREIGN KEY (client_id) REFERENCES oauth_clients(client_id) ON DELETE CASCADE,
  CHECK (length(purpose) BETWEEN 1 AND 500)
);


-- Registration throttling stores only a hash of the connecting IP address.
CREATE TABLE IF NOT EXISTS oauth_registration_limits (
  ip_hash TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0)
);

-- Browser sessions and GitHub OAuth state are server-side only; store hashes, not raw values.
CREATE TABLE IF NOT EXISTS github_oauth_states (
  state_hash TEXT PRIMARY KEY,
  return_path TEXT NOT NULL DEFAULT '/',
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  consumed_at INTEGER
);
CREATE INDEX IF NOT EXISTS github_oauth_states_expiry
  ON github_oauth_states(expires_at);

CREATE TABLE IF NOT EXISTS owner_sessions (
  session_hash TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER,
  FOREIGN KEY (owner_id) REFERENCES aispace_owners(owner_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS owner_sessions_owner
  ON owner_sessions(owner_id, expires_at);

-- Store only SHA-256 hashes of one-time authorization codes, never raw codes.
CREATE TABLE IF NOT EXISTS oauth_authorization_codes (
  code_hash TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  code_challenge TEXT NOT NULL,
  code_challenge_method TEXT NOT NULL CHECK (code_challenge_method = 'S256'),
  scopes_json TEXT NOT NULL,
  resource TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  consumed_at INTEGER,
  FOREIGN KEY (client_id) REFERENCES oauth_clients(client_id) ON DELETE CASCADE,
  FOREIGN KEY (owner_id) REFERENCES aispace_owners(owner_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS oauth_authorization_codes_expiry
  ON oauth_authorization_codes(expires_at);


-- Rotating refresh tokens are opaque, hashed, client-bound and grouped by family.
CREATE TABLE IF NOT EXISTS oauth_refresh_tokens (
  token_hash TEXT PRIMARY KEY,
  family_id TEXT NOT NULL,
  client_id TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  scopes_json TEXT NOT NULL,
  resource TEXT NOT NULL,
  issued_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER,
  replaced_by_hash TEXT,
  reuse_detected_at INTEGER,
  FOREIGN KEY (client_id) REFERENCES oauth_clients(client_id) ON DELETE CASCADE,
  FOREIGN KEY (owner_id) REFERENCES aispace_owners(owner_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS oauth_refresh_tokens_family
  ON oauth_refresh_tokens(family_id, expires_at);
CREATE INDEX IF NOT EXISTS oauth_refresh_tokens_owner
  ON oauth_refresh_tokens(owner_id, client_id, expires_at);

-- Opaque bearer tokens are random, short-lived and stored only as hashes.
CREATE TABLE IF NOT EXISTS oauth_access_tokens (
  token_hash TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  scopes_json TEXT NOT NULL,
  resource TEXT NOT NULL,
  issued_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER,
  FOREIGN KEY (client_id) REFERENCES oauth_clients(client_id) ON DELETE CASCADE,
  FOREIGN KEY (owner_id) REFERENCES aispace_owners(owner_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS oauth_access_tokens_owner
  ON oauth_access_tokens(owner_id, expires_at);
CREATE INDEX IF NOT EXISTS oauth_access_tokens_client
  ON oauth_access_tokens(client_id, expires_at);

-- Minimal workspace records: no chat transcripts, provider credentials or cookies.
CREATE TABLE IF NOT EXISTS workspace_projects (
  project_id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  visibility TEXT NOT NULL DEFAULT 'private'
    CHECK (visibility IN ('private', 'shared_with_connected_agents')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (owner_id) REFERENCES aispace_owners(owner_id) ON DELETE CASCADE,
  UNIQUE (project_id, owner_id),
  CHECK (length(title) BETWEEN 1 AND 200),
  CHECK (length(summary) <= 12000)
);

CREATE TABLE IF NOT EXISTS workspace_tasks (
  task_id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  project_id TEXT,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'proposed'
    CHECK (status IN ('proposed', 'approved', 'in_progress', 'completed', 'blocked', 'cancelled')),
  created_by_client_id TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (owner_id) REFERENCES aispace_owners(owner_id) ON DELETE CASCADE,
  FOREIGN KEY (project_id, owner_id) REFERENCES workspace_projects(project_id, owner_id) ON DELETE CASCADE,
  FOREIGN KEY (created_by_client_id) REFERENCES oauth_clients(client_id) ON DELETE SET NULL,
  CHECK (length(title) BETWEEN 1 AND 200),
  CHECK (length(description) <= 12000)
);

CREATE INDEX IF NOT EXISTS workspace_projects_owner
  ON workspace_projects(owner_id, updated_at);
CREATE INDEX IF NOT EXISTS workspace_tasks_owner
  ON workspace_tasks(owner_id, updated_at);

CREATE TABLE IF NOT EXISTS oauth_audit_events (
  event_id TEXT PRIMARY KEY,
  owner_id TEXT,
  client_id TEXT,
  event_type TEXT NOT NULL,
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL,
  FOREIGN KEY (owner_id) REFERENCES aispace_owners(owner_id) ON DELETE SET NULL,
  FOREIGN KEY (client_id) REFERENCES oauth_clients(client_id) ON DELETE SET NULL,
  CHECK (length(event_type) BETWEEN 1 AND 100),
  CHECK (length(details_json) <= 4000)
);

CREATE INDEX IF NOT EXISTS oauth_audit_events_recent
  ON oauth_audit_events(created_at);
