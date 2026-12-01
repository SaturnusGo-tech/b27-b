import { PostgresDatabaseService } from "../../../../../../shared/persistence/postgres/services/postgres-database/postgres-database.service";
import type {
  AnalysisActiveJobsSummary,
  AnalysisActiveJobRecord,
  AnalysisExecutionJobFailure,
  AnalysisExecutionJobRecord,
  AnalysisJobQueueDepth,
} from "../../../types/analysis-job/model/analysis-job.types";
import type { AnalysisActiveJobRow, AnalysisExecutionJobRow } from "../../../types/database/analysis-job-row.types";

export abstract class AnalysisJobsRepositoryRuntimeBase {
  protected abstract readonly database: PostgresDatabaseService;

  abstract enqueue(
    jobId: string,
    sessionId: string,
    maxAttempts: number,
  ): Promise<void>;

  abstract claimNext(
    workerId: string,
    leaseMs: number,
  ): Promise<AnalysisExecutionJobRecord | null>;

  abstract heartbeat(
    jobId: string,
    workerId: string,
    leaseMs: number,
  ): Promise<boolean>;

  abstract complete(jobId: string, workerId: string): Promise<boolean>;

  abstract reschedule(
    jobId: string,
    workerId: string,
    runAfter: string,
    failure: AnalysisExecutionJobFailure,
  ): Promise<boolean>;

  abstract defer(
    jobId: string,
    workerId: string,
    runAfter: string,
    failure: AnalysisExecutionJobFailure,
  ): Promise<boolean>;

  abstract fail(
    jobId: string,
    workerId: string,
    failure: AnalysisExecutionJobFailure,
  ): Promise<boolean>;

  abstract expire(
    jobId: string,
    workerId: string,
    failure: AnalysisExecutionJobFailure,
  ): Promise<boolean>;

  abstract cancelBySessionId(
    sessionId: string,
    failure: AnalysisExecutionJobFailure,
  ): Promise<number>;

  abstract lockStaleRunning(
    workerId: string,
    staleBeforeIso: string,
    nowIso: string,
    limit: number,
    leaseMs: number,
  ): Promise<readonly AnalysisExecutionJobRecord[]>;

  abstract getBySessionId(
    sessionId: string,
  ): Promise<AnalysisExecutionJobRecord | null>;

  abstract queueDepth(): Promise<AnalysisJobQueueDepth>;

  abstract activeForUser(
    userId: string,
    limit?: number,
  ): Promise<AnalysisActiveJobsSummary>;

  protected abstract map(row: AnalysisExecutionJobRow): AnalysisExecutionJobRecord;
  protected abstract mapActive(row: AnalysisActiveJobRow): AnalysisActiveJobRecord;
}
