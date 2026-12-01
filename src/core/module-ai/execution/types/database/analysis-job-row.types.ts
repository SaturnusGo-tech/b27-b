import type { AnalysisExecutionJobStatus } from "../analysis-job/model/analysis-job.types";
import type { AnalysisActiveJobRecord } from "../analysis-job/model/analysis-job.types";

export type AnalysisExecutionJobRow = Readonly<{
  job_id: string;
  session_id: string;
  status: AnalysisExecutionJobStatus;
  attempts: number;
  max_attempts: number;
  run_after: string;
  locked_by: string | null;
  locked_at: string | null;
  heartbeat_at: string | null;
  lease_expires_at: string | null;
  last_error_json: string | null;
  created_at: string;
  updated_at: string;
  finished_at: string | null;
}>;

export type AnalysisJobQueueDepthRow = Readonly<{
  status: "queued" | "running";
  total: string;
}>;

export type AnalysisActiveJobRow = Readonly<{
  job_id: string;
  session_id: string;
  job_status: AnalysisActiveJobRecord["jobStatus"];
  session_status: AnalysisActiveJobRecord["sessionStatus"];
  stage: string;
  mode: string;
  task_title: string | null;
  run_after: string;
  locked_at: string | null;
  heartbeat_at: string | null;
  attempts: number;
  max_attempts: number;
  created_at: string;
  updated_at: string;
}>;
