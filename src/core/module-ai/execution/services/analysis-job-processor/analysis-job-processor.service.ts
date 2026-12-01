import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { PipelineExecutionError } from "../../../../../shared/errors/exceptions/pipeline-execution/pipeline-execution.error";
import { AppMetricsService } from "../../../../../shared/observability/services/app-metrics/app-metrics.service";
import { RequestContextService } from "../../../../../shared/observability/services/request-context/request-context.service";
import { StructuredLoggerService } from "../../../../../shared/observability/services/structured-logger/structured-logger.service";
import { PostgresDatabaseService } from "../../../../../shared/persistence/postgres/services/postgres-database/postgres-database.service";
import { AnalysisSessionStatus } from "../../../sessions/types/analysis-session-status/analysis-session-status";
import { AiProviderReadinessService } from "../../../diagnostics/services/ai-provider-readiness/ai-provider-readiness.service";
import { AnalysisSessionPipelineService } from "../../../sessions/services/analysis-session-pipeline/analysis-session-pipeline.service";
import { AnalysisSessionsRepository } from "../../../sessions/repositories/analysis-sessions/analysis-sessions.repository";
import { ProgressEventFactoryService } from "../../../../../sub-modules/progress/events/services/progress-event-factory/progress-event-factory.service";
import { ProgressPublisherService } from "../../../../../sub-modules/progress/events/services/progress-publisher/progress-publisher.service";
import { ANALYSIS_EXECUTION_ERROR_CODE } from "../../constants/analysis-job/analysis-job.constants";
import { AnalysisJobsRepository } from "../../repositories/analysis-jobs/analysis-jobs.repository";
import type { AnalysisExecutionJobRecord } from "../../types/analysis-job/model/analysis-job.types";
import { AnalysisJobFailureService } from "../analysis-job-failure/analysis-job-failure.service";
import { AnalysisJobRetryPolicyService } from "../analysis-job-retry-policy/analysis-job-retry-policy.service";

@Injectable()
export class AnalysisJobProcessorService {
  public constructor(
    private readonly config: AppConfigService,
    private readonly database: PostgresDatabaseService,
    private readonly jobs: AnalysisJobsRepository,
    private readonly sessions: AnalysisSessionsRepository,
    private readonly pipeline: AnalysisSessionPipelineService,
    private readonly readiness: AiProviderReadinessService,
    private readonly retryPolicy: AnalysisJobRetryPolicyService,
    private readonly failure: AnalysisJobFailureService,
    private readonly events: ProgressEventFactoryService,
    private readonly publisher: ProgressPublisherService,
    private readonly metrics: AppMetricsService,
    private readonly context: RequestContextService,
    private readonly logger: StructuredLoggerService,
  ) {}

  async process(job: AnalysisExecutionJobRecord): Promise<void> {
    const startedAt = Date.now();
    const workerId = this.requireLockOwner(job);
    await this.refreshHeartbeat(job, workerId, true);
    const heartbeat = this.startHeartbeat(job, workerId);

    try {
      await this.context.extend(
        { requestId: `job:${job.jobId}`, correlationId: job.jobId, jobId: job.jobId, sessionId: job.sessionId },
        () => this.execute(job, workerId, startedAt),
      );
    } finally {
      clearInterval(heartbeat);
    }
  }

  private async execute(job: AnalysisExecutionJobRecord, workerId: string, startedAt: number): Promise<void> {
    try {
      const sessionBeforeRun = await this.sessions.findBySessionId(job.sessionId);
      if (sessionBeforeRun) {
        await this.readiness.assertReadyForSelection(
          sessionBeforeRun.request.modelSelection,
          { force: true, reason: "analysis_job_preflight" },
        );
      }

      await this.pipeline.execute(job.sessionId);
      const session = await this.sessions.findBySessionId(job.sessionId);
      if (session && this.isCompleted(session.status)) {
        if (!(await this.jobs.complete(job.jobId, workerId))) {
          this.logLockOwnershipChanged(job, "Analysis job completion was skipped");
          return;
        }
        this.metrics.completedAnalysis(session.status, this.secondsSince(startedAt));
        this.logger.info("Analysis job completed", {
          jobId: job.jobId,
          sessionId: job.sessionId,
          attempts: job.attempts,
          status: session.status,
        });
        return;
      }
      if (session?.status === AnalysisSessionStatus.Cancelled) {
        this.logger.info("Analysis job processor observed a cancelled session", {
          jobId: job.jobId,
          sessionId: job.sessionId,
          attempts: job.attempts,
        });
        return;
      }
      if (session?.status === AnalysisSessionStatus.Failed) {
        if (!(await this.jobs.fail(job.jobId, workerId, {
          code: session.error?.code ?? ANALYSIS_EXECUTION_ERROR_CODE.pipelineFailed,
          message: session.error?.message ?? "Analysis session failed",
          retryable: false,
        }))) {
          this.logLockOwnershipChanged(job, "Analysis job failed state was skipped");
        }
        return;
      }
      throw new PipelineExecutionError(
        ANALYSIS_EXECUTION_ERROR_CODE.pipelineDidNotTerminate,
        "Analysis pipeline returned without a terminal session state",
        { sessionId: job.sessionId },
      );
    } catch (error) {
      await this.handleFailure(job, workerId, error, startedAt);
    }
  }

  private async handleFailure(job: AnalysisExecutionJobRecord, workerId: string, error: unknown, startedAt: number): Promise<void> {
    const session = await this.sessions.findBySessionId(job.sessionId);
    if (session && this.isCompleted(session.status)) {
      if (!(await this.jobs.complete(job.jobId, workerId))) {
        this.logLockOwnershipChanged(job, "Analysis job completion reconciliation was skipped");
      }
      return;
    }
    if (session?.status === AnalysisSessionStatus.Cancelled) {
      this.logger.info("Analysis job failure handling skipped because session was cancelled", {
        jobId: job.jobId,
        sessionId: job.sessionId,
      });
      return;
    }

    const decision = this.retryPolicy.decide(job, error);
    if (decision.action === "defer") {
      const deferred = await this.database.transaction(async () => {
        if (!(await this.jobs.defer(job.jobId, workerId, decision.runAfter, decision.failure))) {
          return false;
        }
        await this.sessions.prepareForRetry(job.sessionId);
        await this.publisher.publish(
          job.sessionId,
          this.events.providerReadinessWaiting(
            decision.delayMs,
            decision.failure,
          ),
        );
        return true;
      });

      if (!deferred) {
        this.logLockOwnershipChanged(job, "Analysis job provider readiness deferral was skipped");
        return;
      }

      this.logger.warn("Analysis job deferred until AI provider is ready", {
        jobId: job.jobId,
        sessionId: job.sessionId,
        attemptsBeforeDefer: job.attempts,
        attemptsPreserved: decision.attemptsPreserved,
        code: decision.failure.code,
        delayMs: decision.delayMs,
        runAfter: decision.runAfter,
      });
      return;
    }

    if (decision.action === "retry") {
      const scheduled = await this.database.transaction(async () => {
        if (!(await this.jobs.reschedule(job.jobId, workerId, decision.runAfter, decision.failure))) {
          return false;
        }
        await this.sessions.prepareForRetry(job.sessionId);
        await this.publisher.publish(
          job.sessionId,
          this.events.retryScheduled(
            job.attempts,
            job.maxAttempts,
            decision.delayMs,
            decision.failure,
          ),
        );
        return true;
      });
      if (!scheduled) {
        this.logLockOwnershipChanged(job, "Analysis job retry scheduling was skipped");
        return;
      }
      this.metrics.retriedAnalysis(decision.failure.code);
      this.logger.warn("Analysis job scheduled for retry", {
        jobId: job.jobId,
        sessionId: job.sessionId,
        attempts: job.attempts,
        maxAttempts: job.maxAttempts,
        code: decision.failure.code,
        delayMs: decision.delayMs,
      });
      return;
    }

    const failedSession = await this.failure.persistTerminalFailure(job, decision.failure, "failed");
    if (failedSession) {
      await this.failure.publishFailureSideEffects(failedSession, decision.failure, this.secondsSince(startedAt));
    }
  }

  private startHeartbeat(job: AnalysisExecutionJobRecord, workerId: string): NodeJS.Timeout {
    return setInterval(() => {
      void this.refreshHeartbeat(job, workerId, false).catch((error: unknown) => {
        this.logger.warn("Analysis job heartbeat failed", { jobId: job.jobId, sessionId: job.sessionId, error: String(error) });
      });
    }, this.config.analysisExecution.heartbeatIntervalMs);
  }

  private async refreshHeartbeat(job: AnalysisExecutionJobRecord, workerId: string, failFast: boolean): Promise<void> {
    if (await this.jobs.heartbeat(job.jobId, workerId, this.config.analysisExecution.leaseMs)) return;
    const session = await this.sessions.findBySessionId(job.sessionId);
    if (session?.status === AnalysisSessionStatus.Cancelled) return;
    if (failFast) {
      throw new PipelineExecutionError(
        ANALYSIS_EXECUTION_ERROR_CODE.jobLeaseNotOwned,
        "Analysis worker does not own the job lease before execution",
        { jobId: job.jobId, sessionId: job.sessionId },
      );
    }
    this.logLockOwnershipChanged(job, "Analysis job heartbeat could not renew the lease");
  }

  private requireLockOwner(job: AnalysisExecutionJobRecord): string {
    if (job.lockedBy) return job.lockedBy;
    throw new PipelineExecutionError(
      ANALYSIS_EXECUTION_ERROR_CODE.jobLockOwnerMissing,
      "Analysis job does not have an execution lock owner",
      { jobId: job.jobId, sessionId: job.sessionId },
    );
  }

  private logLockOwnershipChanged(job: AnalysisExecutionJobRecord, message: string): void {
    this.logger.warn(message, { jobId: job.jobId, sessionId: job.sessionId, code: ANALYSIS_EXECUTION_ERROR_CODE.jobLeaseLost });
  }

  private isCompleted(status: AnalysisSessionStatus): boolean {
    return status === AnalysisSessionStatus.Completed || status === AnalysisSessionStatus.CompletedWithWarnings;
  }

  private secondsSince(startedAt: number): number {
    return Math.max((Date.now() - startedAt) / 1000, 0);
  }
}
