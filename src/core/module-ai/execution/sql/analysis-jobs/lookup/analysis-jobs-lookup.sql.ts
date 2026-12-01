import { ANALYSIS_JOB_SELECT_SQL } from "../select/analysis-jobs-select.sql";

export const ANALYSIS_JOB_QUEUE_DEPTH_SQL = `SELECT status, COUNT(*)::text AS total
FROM analysis_execution_jobs
WHERE status IN ('queued', 'running')
GROUP BY status`;

export const SELECT_ANALYSIS_JOB_BY_SESSION_ID_SQL = `${ANALYSIS_JOB_SELECT_SQL}
WHERE session_id = $1::uuid`;


export const SELECT_ACTIVE_ANALYSIS_JOBS_FOR_USER_SQL = `SELECT
  job.job_id::text AS job_id,
  job.session_id::text AS session_id,
  job.status AS job_status,
  session.status AS session_status,
  session.stage,
  session.mode,
  COALESCE(
    NULLIF(session.result_json #>> '{scopes,0,trackerTitle}', ''),
    NULLIF(session.result_json #>> '{scopes,0,trackerKey}', ''),
    NULLIF(session.request_json #>> '{trackerReferences,0,reference}', ''),
    'Анализ Sova'
  ) AS task_title,
  job.run_after,
  job.locked_at,
  job.heartbeat_at,
  job.attempts,
  job.max_attempts,
  job.created_at,
  job.updated_at
FROM analysis_execution_jobs AS job
INNER JOIN analysis_sessions AS session
  ON session.session_id = job.session_id
WHERE session.user_id = $1
  AND job.status IN ('queued', 'running')
  AND session.status IN ('created', 'running')
ORDER BY
  CASE job.status WHEN 'running' THEN 0 ELSE 1 END,
  job.run_after ASC,
  job.created_at ASC
LIMIT $2`;
