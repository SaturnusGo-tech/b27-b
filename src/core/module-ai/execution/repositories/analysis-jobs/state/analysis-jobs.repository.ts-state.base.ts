import { Injectable } from "@nestjs/common";

import { PostgresDatabaseService } from "../../../../../../shared/persistence/postgres/services/postgres-database/postgres-database.service";
import type {
  AnalysisActiveJobsSummary,
  AnalysisActiveJobRecord,
  AnalysisExecutionJobFailure,
  AnalysisExecutionJobRecord,
  AnalysisJobQueueDepth,
} from "../../../types/analysis-job/model/analysis-job.types";
import type {
  AnalysisActiveJobRow,
  AnalysisExecutionJobRow,
  AnalysisJobQueueDepthRow,
} from "../../../types/database/analysis-job-row.types";
import {
  ANALYSIS_JOB_QUEUE_DEPTH_SQL,
  CANCEL_ANALYSIS_JOB_BY_SESSION_ID_SQL,
  SELECT_ANALYSIS_JOB_BY_SESSION_ID_SQL,
  CLAIM_NEXT_ANALYSIS_JOB_SQL,
  COMPLETE_ANALYSIS_JOB_SQL,
  EXPIRE_ANALYSIS_JOB_SQL,
  FAIL_ANALYSIS_JOB_SQL,
  HEARTBEAT_ANALYSIS_JOB_SQL,
  INSERT_ANALYSIS_JOB_SQL,
  LOCK_STALE_ANALYSIS_JOBS_SQL,
  RESCHEDULE_ANALYSIS_JOB_SQL,
  SELECT_ACTIVE_ANALYSIS_JOBS_FOR_USER_SQL,
} from "../../../sql/analysis-jobs/analysis-jobs.sql";
import { AnalysisJobsRepositoryQueueBase } from "../queue/analysis-jobs.repository.ts-queue.base";

export abstract class AnalysisJobsRepositoryStateBase extends AnalysisJobsRepositoryQueueBase {
  async fail(
      jobId: string,
      workerId: string,
      failure: AnalysisExecutionJobFailure,
    ): Promise<boolean> {
      const changed = await this.database.run(FAIL_ANALYSIS_JOB_SQL, [
        jobId,
        workerId,
        JSON.stringify(failure),
        new Date().toISOString(),
      ]);
      return changed === 1;
    }
  async expire(
      jobId: string,
      workerId: string,
      failure: AnalysisExecutionJobFailure,
    ): Promise<boolean> {
      const changed = await this.database.run(EXPIRE_ANALYSIS_JOB_SQL, [
        jobId,
        workerId,
        JSON.stringify(failure),
        new Date().toISOString(),
      ]);
      return changed === 1;
    }
  async cancelBySessionId(
      sessionId: string,
      failure: AnalysisExecutionJobFailure,
    ): Promise<number> {
      return this.database.run(CANCEL_ANALYSIS_JOB_BY_SESSION_ID_SQL, [
        sessionId,
        JSON.stringify(failure),
        new Date().toISOString(),
      ]);
    }
  async lockStaleRunning(
      workerId: string,
      staleBeforeIso: string,
      nowIso: string,
      limit: number,
      leaseMs: number,
    ): Promise<readonly AnalysisExecutionJobRecord[]> {
      const leaseExpiresAt = new Date(Date.parse(nowIso) + leaseMs).toISOString();
      const rows = await this.database.transaction(() =>
        this.database.all<AnalysisExecutionJobRow>(
          LOCK_STALE_ANALYSIS_JOBS_SQL,
          [staleBeforeIso, limit, workerId, nowIso, leaseExpiresAt],
        ),
      );
      return rows.map((row) => this.map(row));
    }
  async getBySessionId(
      sessionId: string,
    ): Promise<AnalysisExecutionJobRecord | null> {
      const row = await this.database.get<AnalysisExecutionJobRow>(
        SELECT_ANALYSIS_JOB_BY_SESSION_ID_SQL,
        [sessionId],
      );
      return row ? this.map(row) : null;
    }
  async queueDepth(): Promise<AnalysisJobQueueDepth> {
      const rows = await this.database.all<AnalysisJobQueueDepthRow>(
        ANALYSIS_JOB_QUEUE_DEPTH_SQL,
      );
      const counts = new Map(rows.map((row) => [row.status, Number(row.total)]));
      return {
        queued: counts.get("queued") ?? 0,
        running: counts.get("running") ?? 0,
      };
    }
}
