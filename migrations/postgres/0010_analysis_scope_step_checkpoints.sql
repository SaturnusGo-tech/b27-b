CREATE TABLE IF NOT EXISTS analysis_scope_step_checkpoints (
  session_id UUID NOT NULL REFERENCES analysis_sessions(session_id) ON DELETE CASCADE,
  scope_id TEXT NOT NULL,
  checkpoint_key TEXT NOT NULL,
  status TEXT NOT NULL CHECK (
    status IN ('completed')
  ),
  payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  observation_json JSONB,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (session_id, scope_id, checkpoint_key)
);

CREATE INDEX IF NOT EXISTS idx_analysis_scope_step_checkpoints_session_scope
  ON analysis_scope_step_checkpoints(session_id, scope_id);
