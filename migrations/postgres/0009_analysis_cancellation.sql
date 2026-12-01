ALTER TABLE analysis_sessions
  DROP CONSTRAINT IF EXISTS analysis_sessions_status_check;

ALTER TABLE analysis_sessions
  ADD CONSTRAINT analysis_sessions_status_check CHECK (
    status IN (
      'created',
      'running',
      'completed',
      'completed_with_warnings',
      'failed',
      'cancelled'
    )
  );

ALTER TABLE analysis_execution_jobs
  DROP CONSTRAINT IF EXISTS analysis_execution_jobs_status_check;

ALTER TABLE analysis_execution_jobs
  ADD CONSTRAINT analysis_execution_jobs_status_check CHECK (
    status IN (
      'queued',
      'running',
      'completed',
      'failed',
      'expired',
      'cancelled'
    )
  );
