import { Injectable } from "@nestjs/common";

import { PostgresDatabaseService } from "../../../../../shared/persistence/postgres/services/postgres-database/postgres-database.service";
import { AppMetricsService } from "../../../../../shared/observability/services/app-metrics/app-metrics.service";
import { StructuredLoggerService } from "../../../../../shared/observability/services/structured-logger/structured-logger.service";
import { AnalysisScopePreparationService } from "../../../sessions/services/analysis-scope-preparation/analysis-scope-preparation.service";
import { AnalysisSessionsRepository } from "../../../sessions/repositories/analysis-sessions/analysis-sessions.repository";
import { AnalysisScopeRunsRepository } from "../../../sessions/repositories/analysis-scope-runs/analysis-scope-runs.repository";
import { ProgressEventFactoryService } from "../../../../../sub-modules/progress/events/services/progress-event-factory/progress-event-factory.service";
import { ProgressPublisherService } from "../../../../../sub-modules/progress/events/services/progress-publisher/progress-publisher.service";
import { TrackerAnalysisResultPublicationService } from "../../../../module-tracker/analysis-tasks/services/tracker-analysis-result-publication/tracker-analysis-result-publication.service";
import type { AnalysisFailure, AnalysisSessionRecord } from "../../../sessions/types/analysis-session/analysis-session.types";
import { AnalysisSessionStatus } from "../../../sessions/types/analysis-session-status/analysis-session-status";
import type {
  AnalysisExecutionJobFailure,
  AnalysisExecutionJobRecord,
  AnalysisTerminalJobStatus,
} from "../../types/analysis-job/model/analysis-job.types";
import { AnalysisJobsRepository } from "../../repositories/analysis-jobs/analysis-jobs.repository";

@Injectable()
export class AnalysisJobFailureService {
  public constructor(
    private readonly database: PostgresDatabaseService,
    private readonly jobs: AnalysisJobsRepository,
    private readonly sessions: AnalysisSessionsRepository,
    private readonly scopeRuns: AnalysisScopeRunsRepository,
    private readonly scopePreparation: AnalysisScopePreparationService,
    private readonly publication: TrackerAnalysisResultPublicationService,
    private readonly events: ProgressEventFactoryService,
    private readonly publisher: ProgressPublisherService,
    private readonly metrics: AppMetricsService,
    private readonly logger: StructuredLoggerService,
  ) {}

  async persistTerminalFailure(
    job: AnalysisExecutionJobRecord,
    failure: AnalysisExecutionJobFailure,
    terminalJobStatus: AnalysisTerminalJobStatus,
  ): Promise<AnalysisSessionRecord | null> {
    const session = await this.sessions.findBySessionId(job.sessionId);
    if (!session || !this.isActive(session.status)) {
      return null;
    }

    const workerId = job.lockedBy;
    if (!workerId) {
      this.logger.warn(
        "Analysis terminal failure persistence was skipped because the job has no lock owner",
        { jobId: job.jobId, sessionId: job.sessionId },
      );
      return null;
    }

    const persisted = await this.database.transaction(async () => {
      const jobChanged = terminalJobStatus === "expired"
        ? await this.jobs.expire(job.jobId, workerId, failure)
        : await this.jobs.fail(job.jobId, workerId, failure);

      if (!jobChanged) {
        return false;
      }

      await this.sessions.fail(job.sessionId, this.toSessionFailure(failure));
      await this.scopeRuns.releaseActiveReservations(job.sessionId);
      await this.publisher.publish(
        job.sessionId,
        this.events.sessionFailed(failure, job.attempts, job.maxAttempts),
      );
      return true;
    });

    if (!persisted) {
      this.logger.warn(
        "Analysis terminal failure persistence was skipped because the lease owner changed",
        { jobId: job.jobId, sessionId: job.sessionId, code: failure.code },
      );
      return null;
    }

    return session;
  }

  async publishFailureSideEffects(
    session: AnalysisSessionRecord,
    failure: AnalysisExecutionJobFailure,
    durationSeconds: number,
  ): Promise<void> {
    const sessionFailure = this.toSessionFailure(failure);
    const plans = this.scopePreparation.prepare(session.request);
    await this.publication.publishFailed(session, plans, sessionFailure);
    this.metrics.failedAnalysis(failure.code, durationSeconds);
    this.logger.error("Analysis job failed", {
      sessionId: session.sessionId,
      code: failure.code,
      retryable: failure.retryable,
      category: failure.category ?? null,
      httpStatus: failure.httpStatus ?? null,
      metadata: failure.metadata ?? null,
    });
  }

  private toSessionFailure(failure: AnalysisExecutionJobFailure): AnalysisFailure {
    return { code: failure.code, message: failure.message };
  }

  private isActive(status: AnalysisSessionStatus): boolean {
    return (
      status === AnalysisSessionStatus.Created ||
      status === AnalysisSessionStatus.Running
    );
  }
}
