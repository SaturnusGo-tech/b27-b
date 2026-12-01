import type {
  AnalysisExecutionJobFailure,
  AnalysisExecutionJobRecord,
} from "../../../types/analysis-job/model/analysis-job.types";
import type { AnalysisExecutionJobRow } from "../../../types/database/analysis-job-row.types";
import {
  CLAIM_NEXT_ANALYSIS_JOB_SQL,
  COMPLETE_ANALYSIS_JOB_SQL,
  DEFER_ANALYSIS_JOB_SQL,
  HEARTBEAT_ANALYSIS_JOB_SQL,
  INSERT_ANALYSIS_JOB_SQL,
  RESCHEDULE_ANALYSIS_JOB_SQL,
} from "../../../sql/analysis-jobs/analysis-jobs.sql";
import { AnalysisJobsRepositoryRuntimeBase } from "../runtime/analysis-jobs.repository.ts-runtime.base";

export abstract class AnalysisJobsRepositoryQueueBase extends AnalysisJobsRepositoryRuntimeBase {
  async enqueue(
    jobId: string,
    sessionId: string,
    maxAttempts: number,
  ): Promise<void> {
    const timestamp = new Date().toISOString();
    await this.database.run(INSERT_ANALYSIS_JOB_SQL, [
      jobId,
      sessionId,
      maxAttempts,
      timestamp,
    ]);
  }

  async claimNext(
    workerId: string,
    leaseMs: number,
  ): Promise<AnalysisExecutionJobRecord | null> {
    return this.database.transaction(async () => {
      const now = new Date();
      const row = await this.database.get<AnalysisExecutionJobRow>(
        CLAIM_NEXT_ANALYSIS_JOB_SQL,
        [
          now.toISOString(),
          workerId,
          new Date(now.getTime() + leaseMs).toISOString(),
        ],
      );
      return row ? this.map(row) : null;
    });
  }

  async heartbeat(
    jobId: string,
    workerId: string,
    leaseMs: number,
  ): Promise<boolean> {
    const now = new Date();
    const changed = await this.database.run(HEARTBEAT_ANALYSIS_JOB_SQL, [
      jobId,
      workerId,
      now.toISOString(),
      new Date(now.getTime() + leaseMs).toISOString(),
    ]);
    return changed === 1;
  }

  async complete(jobId: string, workerId: string): Promise<boolean> {
    const changed = await this.database.run(COMPLETE_ANALYSIS_JOB_SQL, [
      jobId,
      workerId,
      new Date().toISOString(),
    ]);
    return changed === 1;
  }

  async reschedule(
    jobId: string,
    workerId: string,
    runAfter: string,
    failure: AnalysisExecutionJobFailure,
  ): Promise<boolean> {
    const changed = await this.database.run(RESCHEDULE_ANALYSIS_JOB_SQL, [
      jobId,
      workerId,
      runAfter,
      JSON.stringify(failure),
      new Date().toISOString(),
    ]);
    return changed === 1;
  }

  async defer(
    jobId: string,
    workerId: string,
    runAfter: string,
    failure: AnalysisExecutionJobFailure,
  ): Promise<boolean> {
    const changed = await this.database.run(DEFER_ANALYSIS_JOB_SQL, [
      jobId,
      workerId,
      runAfter,
      JSON.stringify(failure),
      new Date().toISOString(),
    ]);
    return changed === 1;
  }
}
