CREATE TABLE IF NOT EXISTS analysis_execution_jobs (
  job_id UUID PRIMARY KEY,
  session_id UUID NOT NULL UNIQUE REFERENCES analysis_sessions(session_id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (
    status IN ('queued', 'running', 'completed', 'failed', 'expired')
  ),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts INTEGER NOT NULL CHECK (max_attempts > 0),
  run_after TEXT NOT NULL,
  locked_by TEXT,
  locked_at TEXT,
  heartbeat_at TEXT,
  lease_expires_at TEXT,
  last_error_json JSONB,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  finished_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_analysis_execution_jobs_claim
  ON analysis_execution_jobs(status, run_after, created_at);

CREATE INDEX IF NOT EXISTS idx_analysis_execution_jobs_lease
  ON analysis_execution_jobs(status, lease_expires_at);

CREATE INDEX IF NOT EXISTS idx_analysis_execution_jobs_session
  ON analysis_execution_jobs(session_id);
