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
import { AnalysisJobsRepositoryStateBase } from "../state/analysis-jobs.repository.ts-state.base";

export abstract class AnalysisJobsRepositoryLookupBase extends AnalysisJobsRepositoryStateBase {
  async activeForUser(
      userId: string,
      limit?: number,
    ): Promise<AnalysisActiveJobsSummary> {
      const rows = await this.database.all<AnalysisActiveJobRow>(
        SELECT_ACTIVE_ANALYSIS_JOBS_FOR_USER_SQL,
        [userId, limit],
      );
      const items = rows.map((row) => this.mapActive(row));
      return {
        running: items.filter((item) => item.jobStatus === "running"),
        queued: items.filter((item) => item.jobStatus === "queued"),
      };
    }
  protected map(row: AnalysisExecutionJobRow): AnalysisExecutionJobRecord {
      return {
        jobId: row.job_id,
        sessionId: row.session_id,
        status: row.status,
        attempts: row.attempts,
        maxAttempts: row.max_attempts,
        runAfter: row.run_after,
        lockedBy: row.locked_by,
        lockedAt: row.locked_at,
        heartbeatAt: row.heartbeat_at,
        leaseExpiresAt: row.lease_expires_at,
        lastError: row.last_error_json
          ? (JSON.parse(row.last_error_json) as AnalysisExecutionJobFailure)
          : null,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        finishedAt: row.finished_at,
      };
    }
  protected mapActive(row: AnalysisActiveJobRow): AnalysisActiveJobRecord {
      return {
        jobId: row.job_id,
        sessionId: row.session_id,
        jobStatus: row.job_status,
        sessionStatus: row.session_status,
        stage: row.stage,
        mode: row.mode,
        taskTitle: row.task_title?.trim() || "Анализ Sova",
        runAfter: row.run_after,
        lockedAt: row.locked_at,
        heartbeatAt: row.heartbeat_at,
        attempts: row.attempts,
        maxAttempts: row.max_attempts,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    }
}
