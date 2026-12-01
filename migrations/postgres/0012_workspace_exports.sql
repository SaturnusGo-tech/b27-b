CREATE TABLE workspace_exports (
  id BIGSERIAL PRIMARY KEY,
  owner_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('document', 'test_cases', 'issue')),
  resource_key TEXT NOT NULL,
  title TEXT NOT NULL,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (owner_id, kind, resource_key)
);
