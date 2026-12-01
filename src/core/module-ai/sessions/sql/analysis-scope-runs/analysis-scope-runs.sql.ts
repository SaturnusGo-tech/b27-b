export const INSERT_ANALYSIS_SCOPE_RUN_SQL = `INSERT INTO analysis_scope_runs (
  session_id,
  scope_id,
  source_issue_key,
  scope_fingerprint,
  created_at
) VALUES ($1::uuid, $2, $3, $4, $5)
ON CONFLICT (session_id, scope_id) DO NOTHING`;

export const INSERT_ACTIVE_SCOPE_RESERVATION_SQL = `INSERT INTO analysis_active_scope_reservations (
  scope_fingerprint,
  session_id,
  scope_id,
  source_issue_key,
  created_at
) VALUES ($1, $2::uuid, $3, $4, $5)
ON CONFLICT (scope_fingerprint) DO NOTHING`;

export const SELECT_ACTIVE_SCOPE_RESERVATION_SQL = `SELECT
  scope_fingerprint,
  session_id::text AS session_id,
  scope_id,
  source_issue_key,
  created_at
FROM analysis_active_scope_reservations
WHERE scope_fingerprint = $1`;

export const DELETE_ACTIVE_SCOPE_RESERVATIONS_BY_SESSION_SQL = `DELETE FROM analysis_active_scope_reservations
WHERE session_id = $1::uuid`;

export const DELETE_TERMINAL_ACTIVE_SCOPE_RESERVATIONS_SQL = `DELETE FROM analysis_active_scope_reservations
WHERE session_id IN (
  SELECT session_id
  FROM analysis_sessions
  WHERE status IN ('completed', 'completed_with_warnings', 'failed', 'cancelled')
)`;

export const SELECT_EXACT_ACTIVE_SCOPE_COLLISIONS_SQL = `SELECT
  session.session_id::text AS session_id,
  session.status,
  session.stage,
  session.created_at,
  session.completed_at
FROM analysis_active_scope_reservations AS reservation
INNER JOIN analysis_sessions AS session
  ON session.session_id = reservation.session_id
WHERE reservation.scope_fingerprint = $1
  AND session.status IN ('created', 'running')
ORDER BY session.created_at DESC, session.session_id DESC
LIMIT 3`;

export const SELECT_EXACT_COMPLETED_SCOPE_COLLISIONS_SQL = `SELECT
  session.session_id::text AS session_id,
  session.status,
  session.stage,
  session.created_at,
  session.completed_at
FROM analysis_scope_runs AS scope_run
INNER JOIN analysis_sessions AS session
  ON session.session_id = scope_run.session_id
WHERE scope_run.scope_fingerprint = $1
  AND session.status IN ('completed', 'completed_with_warnings')
ORDER BY session.completed_at DESC, session.created_at DESC, session.session_id DESC
LIMIT 3`;

export const SELECT_SAME_ROOT_ACTIVE_SCOPE_COLLISIONS_SQL = `SELECT
  session.session_id::text AS session_id,
  session.status,
  session.stage,
  session.created_at,
  session.completed_at
FROM analysis_active_scope_reservations AS reservation
INNER JOIN analysis_sessions AS session
  ON session.session_id = reservation.session_id
WHERE reservation.source_issue_key = $1
  AND reservation.scope_fingerprint <> $2
  AND session.status IN ('created', 'running')
ORDER BY session.created_at DESC, session.session_id DESC
LIMIT 3`;

export const SELECT_SAME_ROOT_COMPLETED_SCOPE_COLLISIONS_SQL = `SELECT
  session.session_id::text AS session_id,
  session.status,
  session.stage,
  session.created_at,
  session.completed_at
FROM analysis_scope_runs AS scope_run
INNER JOIN analysis_sessions AS session
  ON session.session_id = scope_run.session_id
WHERE scope_run.source_issue_key = $1
  AND scope_run.scope_fingerprint <> $2
  AND session.status IN ('completed', 'completed_with_warnings')
ORDER BY session.completed_at DESC, session.created_at DESC, session.session_id DESC
LIMIT 3`;

export const SELECT_ANALYSIS_SCOPE_RUN_COUNTS_SQL = `SELECT
  scope_run.source_issue_key,
  COUNT(DISTINCT scope_run.session_id)::int AS runs_count
FROM analysis_scope_runs AS scope_run
INNER JOIN analysis_sessions AS session
  ON session.session_id = scope_run.session_id
WHERE scope_run.source_issue_key = ANY($1::text[])
  AND session.status IN ('created', 'running', 'completed', 'completed_with_warnings', 'failed')
GROUP BY scope_run.source_issue_key`;
