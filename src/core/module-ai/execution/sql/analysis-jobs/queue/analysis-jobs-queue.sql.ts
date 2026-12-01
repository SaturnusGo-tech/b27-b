export const INSERT_ANALYSIS_JOB_SQL = `INSERT INTO analysis_execution_jobs (
  job_id,
  session_id,
  status,
  attempts,
  max_attempts,
  run_after,
  created_at,
  updated_at
) VALUES ($1::uuid, $2::uuid, 'queued', 0, $3, $4, $4, $4)
ON CONFLICT (session_id) DO NOTHING`;

export const CLAIM_NEXT_ANALYSIS_JOB_SQL = `WITH next_job AS (
  SELECT job_id
  FROM analysis_execution_jobs
  WHERE status = 'queued'
    AND run_after <= $1
  ORDER BY run_after ASC, created_at ASC
  FOR UPDATE SKIP LOCKED
  LIMIT 1
)
UPDATE analysis_execution_jobs AS job
SET status = 'running',
    attempts = attempts + 1,
    locked_by = $2,
    locked_at = $1,
    heartbeat_at = $1,
    lease_expires_at = $3,
    updated_at = $1
FROM next_job
WHERE job.job_id = next_job.job_id
RETURNING
  job.job_id::text AS job_id,
  job.session_id::text AS session_id,
  job.status,
  job.attempts,
  job.max_attempts,
  job.run_after,
  job.locked_by,
  job.locked_at,
  job.heartbeat_at,
  job.lease_expires_at,
  job.last_error_json::text AS last_error_json,
  job.created_at,
  job.updated_at,
  job.finished_at`;

export const LOCK_STALE_ANALYSIS_JOBS_SQL = `WITH stale_job AS (
  SELECT job_id
  FROM analysis_execution_jobs
  WHERE status = 'running'
    AND lease_expires_at IS NOT NULL
    AND lease_expires_at < $1
  ORDER BY lease_expires_at ASC, created_at ASC
  FOR UPDATE SKIP LOCKED
  LIMIT $2
)
UPDATE analysis_execution_jobs AS job
SET locked_by = $3,
    locked_at = $4,
    heartbeat_at = $4,
    lease_expires_at = $5,
    updated_at = $4
FROM stale_job
WHERE job.job_id = stale_job.job_id
RETURNING
  job.job_id::text AS job_id,
  job.session_id::text AS session_id,
  job.status,
  job.attempts,
  job.max_attempts,
  job.run_after,
  job.locked_by,
  job.locked_at,
  job.heartbeat_at,
  job.lease_expires_at,
  job.last_error_json::text AS last_error_json,
  job.created_at,
  job.updated_at,
  job.finished_at`;

