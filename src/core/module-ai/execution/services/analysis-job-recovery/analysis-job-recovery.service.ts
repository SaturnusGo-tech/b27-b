import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { PipelineExecutionError } from "../../../../../shared/errors/exceptions/pipeline-execution/pipeline-execution.error";
import { AppMetricsService } from "../../../../../shared/observability/services/app-metrics/app-metrics.service";
import { StructuredLoggerService } from "../../../../../shared/observability/services/structured-logger/structured-logger.service";
import { PostgresDatabaseService } from "../../../../../shared/persistence/postgres/services/postgres-database/postgres-database.service";
import { AnalysisSessionStatus } from "../../../sessions/types/analysis-session-status/analysis-session-status";
import { AnalysisSessionsRepository } from "../../../sessions/repositories/analysis-sessions/analysis-sessions.repository";
import { ProgressEventFactoryService } from "../../../../../sub-modules/progress/events/services/progress-event-factory/progress-event-factory.service";
import { ProgressPublisherService } from "../../../../../sub-modules/progress/events/services/progress-publisher/progress-publisher.service";
import { ANALYSIS_EXECUTION_ERROR_CODE } from "../../constants/analysis-job/analysis-job.constants";
import type { AnalysisExecutionJobRecord } from "../../types/analysis-job/model/analysis-job.types";
import { AnalysisJobsRepository } from "../../repositories/analysis-jobs/analysis-jobs.repository";
import { AnalysisJobFailureService } from "../analysis-job-failure/analysis-job-failure.service";
import { AnalysisJobRetryPolicyService } from "../analysis-job-retry-policy/analysis-job-retry-policy.service";

@Injectable()
export class AnalysisJobRecoveryService {
  public constructor(
    private readonly config: AppConfigService,
    private readonly database: PostgresDatabaseService,
    private readonly jobs: AnalysisJobsRepository,
    private readonly sessions: AnalysisSessionsRepository,
    private readonly retryPolicy: AnalysisJobRetryPolicyService,
    private readonly failure: AnalysisJobFailureService,
    private readonly events: ProgressEventFactoryService,
    private readonly publisher: ProgressPublisherService,
    private readonly metrics: AppMetricsService,
    private readonly logger: StructuredLoggerService,
  ) {}

  async recoverStaleJobs(workerId: string): Promise<number> {
    const now = Date.now();
    const graceMs = Math.max(
      this.config.analysisExecution.heartbeatIntervalMs * 2,
      this.config.analysisExecution.pollIntervalMs * 2,
    );
    const staleBeforeIso = new Date(now - graceMs).toISOString();
    const nowIso = new Date(now).toISOString();

    const staleJobs = await this.jobs.lockStaleRunning(
      `${workerId}:recovery`,
      staleBeforeIso,
      nowIso,
      this.config.analysisExecution.staleRecoveryBatchSize,
      this.config.analysisExecution.leaseMs,
    );

    for (const job of staleJobs) {
      await this.recoverJob(job);
    }

    return staleJobs.length;
  }

  private async recoverJob(job: AnalysisExecutionJobRecord): Promise<void> {
    const workerId = this.requireLockOwner(job);
    const session = await this.sessions.findBySessionId(job.sessionId);
    if (!session) {
      const expired = await this.jobs.expire(
        job.jobId,
        workerId,
        this.retryPolicy.staleLeaseFailure(),
      );
      if (expired) {
        this.logger.error("Stale job referenced a missing analysis session", {
          jobId: job.jobId,
          sessionId: job.sessionId,
        });
      }
      return;
    }

    if (this.isCompleted(session.status)) {
      const completed = await this.jobs.complete(job.jobId, workerId);
      if (completed) {
        this.logger.info("Stale job reconciled with completed session", {
          jobId: job.jobId,
          sessionId: job.sessionId,
          status: session.status,
        });
      }
      return;
    }

    if (session.status === AnalysisSessionStatus.Failed) {
      await this.jobs.fail(job.jobId, workerId, {
        code: session.error?.code ?? ANALYSIS_EXECUTION_ERROR_CODE.sessionAlreadyFailed,
        message: session.error?.message ?? "Analysis session is already failed",
        retryable: false,
      });
      return;
    }

    const decision = this.retryPolicy.decideFailure(
      job,
      this.retryPolicy.staleLeaseFailure(),
    );

    if (decision.action === "retry") {
      const scheduled = await this.database.transaction(async () => {
        const rescheduled = await this.jobs.reschedule(
          job.jobId,
          workerId,
          decision.runAfter,
          decision.failure,
        );
        if (!rescheduled) {
          return false;
        }

        await this.sessions.prepareForRetry(job.sessionId);
        await this.publisher.publish(
          job.sessionId,
          this.events.recoveryScheduled(
            job.attempts,
            job.maxAttempts,
            decision.failure,
          ),
        );
        return true;
      });

      if (!scheduled) {
        this.logger.warn(
          "Stale analysis job recovery was skipped because the lock owner changed",
          { jobId: job.jobId, sessionId: job.sessionId },
        );
        return;
      }

      this.metrics.retriedAnalysis(decision.failure.code);
      this.logger.warn("Stale analysis job returned to the execution queue", {
        jobId: job.jobId,
        sessionId: job.sessionId,
        attempts: job.attempts,
        maxAttempts: job.maxAttempts,
        delayMs: decision.delayMs,
      });
      return;
    }

    const failedSession = await this.failure.persistTerminalFailure(
      job,
      decision.failure,
      "expired",
    );
    if (failedSession) {
      await this.failure.publishFailureSideEffects(
        failedSession,
        decision.failure,
        0,
      );
    }
  }

  private requireLockOwner(job: AnalysisExecutionJobRecord): string {
    if (job.lockedBy) {
      return job.lockedBy;
    }

    throw new PipelineExecutionError(
      ANALYSIS_EXECUTION_ERROR_CODE.jobLockOwnerMissing,
      "Recovered stale analysis job does not have a lock owner",
      { jobId: job.jobId, sessionId: job.sessionId },
    );
  }

  private isCompleted(status: AnalysisSessionStatus): boolean {
    return (
      status === AnalysisSessionStatus.Completed ||
      status === AnalysisSessionStatus.CompletedWithWarnings
    );
  }
}
