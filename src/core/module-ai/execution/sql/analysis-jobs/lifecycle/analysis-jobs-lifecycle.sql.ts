export const HEARTBEAT_ANALYSIS_JOB_SQL = `UPDATE analysis_execution_jobs
SET heartbeat_at = $3,
    lease_expires_at = $4,
    updated_at = $3
WHERE job_id = $1::uuid
  AND locked_by = $2
  AND status = 'running'`;

export const COMPLETE_ANALYSIS_JOB_SQL = `UPDATE analysis_execution_jobs
SET status = 'completed',
    locked_by = NULL,
    locked_at = NULL,
    heartbeat_at = NULL,
    lease_expires_at = NULL,
    updated_at = $3,
    finished_at = $3
WHERE job_id = $1::uuid
  AND locked_by = $2
  AND status = 'running'`;

export const RESCHEDULE_ANALYSIS_JOB_SQL = `UPDATE analysis_execution_jobs
SET status = 'queued',
    run_after = $3,
    locked_by = NULL,
    locked_at = NULL,
    heartbeat_at = NULL,
    lease_expires_at = NULL,
    last_error_json = $4::jsonb,
    updated_at = $5
WHERE job_id = $1::uuid
  AND locked_by = $2
  AND status = 'running'`;

export const DEFER_ANALYSIS_JOB_SQL = `UPDATE analysis_execution_jobs
SET status = 'queued',
    attempts = GREATEST(attempts - 1, 0),
    run_after = $3,
    locked_by = NULL,
    locked_at = NULL,
    heartbeat_at = NULL,
    lease_expires_at = NULL,
    last_error_json = $4::jsonb,
    updated_at = $5
WHERE job_id = $1::uuid
  AND locked_by = $2
  AND status = 'running'`;

export const FAIL_ANALYSIS_JOB_SQL = `UPDATE analysis_execution_jobs
SET status = 'failed',
    locked_by = NULL,
    locked_at = NULL,
    heartbeat_at = NULL,
    lease_expires_at = NULL,
    last_error_json = $3::jsonb,
    updated_at = $4,
    finished_at = $4
WHERE job_id = $1::uuid
  AND locked_by = $2
  AND status = 'running'`;

export const EXPIRE_ANALYSIS_JOB_SQL = `UPDATE analysis_execution_jobs
SET status = 'expired',
    locked_by = NULL,
    locked_at = NULL,
    heartbeat_at = NULL,
    lease_expires_at = NULL,
    last_error_json = $3::jsonb,
    updated_at = $4,
    finished_at = $4
WHERE job_id = $1::uuid
  AND locked_by = $2
  AND status = 'running'`;

export const CANCEL_ANALYSIS_JOB_BY_SESSION_ID_SQL = `UPDATE analysis_execution_jobs
SET status = 'cancelled',
    locked_by = NULL,
    locked_at = NULL,
    heartbeat_at = NULL,
    lease_expires_at = NULL,
    last_error_json = $2::jsonb,
    updated_at = $3,
    finished_at = $3
WHERE session_id = $1::uuid
  AND status IN ('queued', 'running')`;

