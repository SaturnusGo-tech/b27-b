CREATE TABLE IF NOT EXISTS analysis_sessions (
  session_id UUID PRIMARY KEY,
  user_id TEXT NOT NULL,
  mode TEXT NOT NULL,
  status TEXT NOT NULL CHECK (
    status IN ('created', 'running', 'completed', 'completed_with_warnings', 'failed')
  ),
  stage TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  event_sequence INTEGER NOT NULL DEFAULT 0 CHECK (event_sequence >= 0),
  idempotency_key TEXT UNIQUE,
  request_json JSONB NOT NULL,
  source_context_json JSONB,
  result_json JSONB,
  warnings_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  error_json JSONB,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_analysis_sessions_status
  ON analysis_sessions(status);

CREATE INDEX IF NOT EXISTS idx_analysis_sessions_user_completed
  ON analysis_sessions(user_id, completed_at DESC, session_id DESC);

CREATE TABLE IF NOT EXISTS analysis_session_idempotency_keys (
  user_id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  session_id UUID NOT NULL REFERENCES analysis_sessions(session_id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, idempotency_key),
  UNIQUE (session_id)
);

CREATE INDEX IF NOT EXISTS idx_analysis_session_idempotency_keys_session
  ON analysis_session_idempotency_keys(session_id);

CREATE TABLE IF NOT EXISTS analysis_progress_events (
  session_id UUID NOT NULL REFERENCES analysis_sessions(session_id) ON DELETE CASCADE,
  sequence INTEGER NOT NULL CHECK (sequence > 0),
  timestamp TEXT NOT NULL,
  event_type TEXT NOT NULL,
  stage TEXT NOT NULL,
  status TEXT NOT NULL,
  message TEXT NOT NULL,
  payload_json JSONB,
  PRIMARY KEY (session_id, sequence)
);

CREATE INDEX IF NOT EXISTS idx_analysis_progress_events_session_sequence
  ON analysis_progress_events(session_id, sequence);

CREATE TABLE IF NOT EXISTS editable_test_cases (
  session_id UUID PRIMARY KEY REFERENCES analysis_sessions(session_id) ON DELETE CASCADE,
  revision INTEGER NOT NULL CHECK (revision > 0),
  cases_json JSONB NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS analysis_history_entries (
  history_number INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  session_id UUID NOT NULL UNIQUE REFERENCES analysis_sessions(session_id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_analysis_history_entries_user_number
  ON analysis_history_entries(user_id, history_number DESC);

CREATE TABLE IF NOT EXISTS analysis_tracker_tasks (
  session_id UUID NOT NULL REFERENCES analysis_sessions(session_id) ON DELETE CASCADE,
  scope_id TEXT NOT NULL,
  source_issue_key TEXT NOT NULL,
  unique_key TEXT NOT NULL UNIQUE,
  publication_status TEXT NOT NULL,
  tracker_issue_id TEXT,
  tracker_issue_key TEXT,
  failure_json JSONB,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (session_id, scope_id)
);

CREATE INDEX IF NOT EXISTS idx_analysis_tracker_tasks_session
  ON analysis_tracker_tasks(session_id, scope_id);

CREATE INDEX IF NOT EXISTS idx_analysis_tracker_tasks_tracker_issue
  ON analysis_tracker_tasks(tracker_issue_key);

CREATE TABLE IF NOT EXISTS analysis_scope_runs (
  session_id UUID NOT NULL REFERENCES analysis_sessions(session_id) ON DELETE CASCADE,
  scope_id TEXT NOT NULL,
  source_issue_key TEXT NOT NULL,
  scope_fingerprint TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (session_id, scope_id)
);

CREATE INDEX IF NOT EXISTS idx_analysis_scope_runs_fingerprint
  ON analysis_scope_runs(scope_fingerprint);

CREATE INDEX IF NOT EXISTS idx_analysis_scope_runs_source_issue_key
  ON analysis_scope_runs(source_issue_key);

CREATE TABLE IF NOT EXISTS analysis_active_scope_reservations (
  scope_fingerprint TEXT PRIMARY KEY,
  session_id UUID NOT NULL REFERENCES analysis_sessions(session_id) ON DELETE CASCADE,
  scope_id TEXT NOT NULL,
  source_issue_key TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_analysis_active_scope_reservations_source_issue_key
  ON analysis_active_scope_reservations(source_issue_key);

CREATE TABLE IF NOT EXISTS analysis_tracker_task_anchors (
  source_issue_key TEXT PRIMARY KEY,
  unique_key TEXT NOT NULL UNIQUE,
  publication_status TEXT NOT NULL CHECK (
    publication_status IN ('pending', 'created', 'failed')
  ),
  reserved_by_session_id UUID NOT NULL,
  reserved_by_scope_id TEXT NOT NULL,
  tracker_issue_id TEXT,
  tracker_issue_key TEXT,
  failure_json JSONB,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_analysis_tracker_task_anchors_tracker_issue_key
  ON analysis_tracker_task_anchors(tracker_issue_key);
