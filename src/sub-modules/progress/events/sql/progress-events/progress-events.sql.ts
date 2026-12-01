export const UPDATE_ANALYSIS_SESSION_EVENT_SEQUENCE_SQL = `UPDATE analysis_sessions
SET event_sequence = event_sequence + 1, updated_at = $1
WHERE session_id = $2::uuid
RETURNING event_sequence`;

export const INSERT_ANALYSIS_PROGRESS_EVENT_SQL = `INSERT INTO analysis_progress_events (
  session_id,
  sequence,
  timestamp,
  event_type,
  stage,
  status,
  message,
  payload_json
) VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8::jsonb)`;

export const SELECT_ANALYSIS_PROGRESS_EVENTS_AFTER_SQL = `SELECT
  session_id::text AS session_id,
  sequence,
  timestamp,
  event_type,
  stage,
  status,
  message,
  payload_json::text AS payload_json
FROM analysis_progress_events
WHERE session_id = $1::uuid AND sequence > $2
ORDER BY sequence ASC`;

export const SELECT_ANALYSIS_PROGRESS_EVENTS_AFTER_LIMIT_SQL = `SELECT
  session_id::text AS session_id,
  sequence,
  timestamp,
  event_type,
  stage,
  status,
  message,
  payload_json::text AS payload_json
FROM analysis_progress_events
WHERE session_id = $1::uuid AND sequence > $2
ORDER BY sequence ASC
LIMIT $3`;
