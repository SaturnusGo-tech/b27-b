export const ANALYSIS_JOB_SELECT_SQL = `SELECT
  job_id::text AS job_id,
  session_id::text AS session_id,
  status,
  attempts,
  max_attempts,
  run_after,
  locked_by,
  locked_at,
  heartbeat_at,
  lease_expires_at,
  last_error_json::text AS last_error_json,
  created_at,
  updated_at,
  finished_at
FROM analysis_execution_jobs`;
