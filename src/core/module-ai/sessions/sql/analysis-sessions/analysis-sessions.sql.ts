export const ANALYSIS_SESSIONS_SELECT_SQL = `SELECT
       session.session_id::text AS session_id,
       session.user_id,
       session.mode,
       session.status,
       session.stage,
       session.revision,
       COALESCE(idempotency.idempotency_key, session.idempotency_key) AS idempotency_key,
       session.request_json::text AS request_json,
       session.source_context_json::text AS source_context_json,
       session.result_json::text AS result_json,
       session.warnings_json::text AS warnings_json,
       session.error_json::text AS error_json,
       session.created_at,
       session.updated_at,
       session.completed_at
FROM analysis_sessions AS session
LEFT JOIN analysis_session_idempotency_keys AS idempotency
  ON idempotency.session_id = session.session_id`;

export const INSERT_ANALYSIS_SESSION_SQL = `INSERT INTO analysis_sessions (
  session_id,
  user_id,
  mode,
  status,
  stage,
  revision,
  idempotency_key,
  request_json,
  warnings_json,
  created_at,
  updated_at
) VALUES ($1::uuid, $2, $3, $4, $5, 1, NULL, $6::jsonb, '[]'::jsonb, $7, $8)`;

export const INSERT_ANALYSIS_SESSION_IDEMPOTENCY_SQL = `INSERT INTO analysis_session_idempotency_keys (
  user_id,
  idempotency_key,
  session_id,
  created_at
) VALUES ($1, $2, $3::uuid, $4)
ON CONFLICT (user_id, idempotency_key) DO NOTHING`;

export const SELECT_ANALYSIS_SESSION_IDEMPOTENCY_SQL = `SELECT session_id::text AS session_id
FROM analysis_session_idempotency_keys
WHERE user_id = $1 AND idempotency_key = $2`;

export const DELETE_ANALYSIS_SESSION_SQL = `DELETE FROM analysis_sessions
WHERE session_id = $1::uuid`;

export const INSERT_ANALYSIS_HISTORY_ENTRY_SQL = `INSERT INTO analysis_history_entries (
  session_id,
  user_id,
  created_at
)
SELECT
  session_id,
  user_id,
  $1
FROM analysis_sessions AS session
WHERE session.session_id = $2::uuid
  AND NOT EXISTS (
    SELECT 1
    FROM analysis_history_entries AS history
    WHERE history.session_id = session.session_id
  )`;

export const UPDATE_ANALYSIS_SESSION_STAGE_SQL = `UPDATE analysis_sessions
SET status = $1, stage = $2, revision = revision + 1, updated_at = $3
WHERE session_id = $4::uuid
  AND status IN ('created', 'running')`;

export const UPDATE_ANALYSIS_SESSION_SOURCE_CONTEXT_SQL = `UPDATE analysis_sessions
SET source_context_json = $1::jsonb,
    warnings_json = $2::jsonb,
    revision = revision + 1,
    updated_at = $3
WHERE session_id = $4::uuid
  AND status IN ('created', 'running')`;

export const COMPLETE_ANALYSIS_SESSION_SQL = `UPDATE analysis_sessions
SET status = $1,
    stage = $2,
    result_json = $3::jsonb,
    warnings_json = $4::jsonb,
    error_json = NULL,
    completed_at = $5,
    updated_at = $6,
    revision = revision + 1
WHERE session_id = $7::uuid
  AND status IN ('created', 'running')`;

export const FAIL_ANALYSIS_SESSION_SQL = `UPDATE analysis_sessions
SET status = $1,
    stage = $2,
    error_json = $3::jsonb,
    completed_at = $4,
    updated_at = $5,
    revision = revision + 1
WHERE session_id = $6::uuid
  AND status IN ('created', 'running')`;

export const CANCEL_ANALYSIS_SESSION_SQL = `UPDATE analysis_sessions
SET status = 'cancelled',
    stage = 'finished',
    error_json = $2::jsonb,
    completed_at = $3,
    updated_at = $3,
    revision = revision + 1
WHERE session_id = $1::uuid
  AND status IN ('created', 'running')`;

export const PREPARE_ANALYSIS_SESSION_RETRY_SQL = `UPDATE analysis_sessions
SET status = 'created',
    error_json = NULL,
    completed_at = NULL,
    updated_at = $2,
    revision = revision + 1
WHERE session_id = $1::uuid
  AND status IN ('created', 'running')`;


export const SELECT_ANALYSIS_SESSION_BY_ID_SQL = `${ANALYSIS_SESSIONS_SELECT_SQL}
WHERE session.session_id = $1::uuid`;

export const SELECT_OWNED_ANALYSIS_SESSION_BY_ID_SQL = `${ANALYSIS_SESSIONS_SELECT_SQL}
WHERE session.session_id = $1::uuid AND session.user_id = $2`;

export const SELECT_ANALYSIS_SESSION_BY_IDEMPOTENCY_KEY_SQL = `${ANALYSIS_SESSIONS_SELECT_SQL}
WHERE idempotency.user_id = $1 AND idempotency.idempotency_key = $2`;

export const DELETE_CREATED_ANALYSIS_SESSION_SQL = `${DELETE_ANALYSIS_SESSION_SQL}
AND status = $2`;
