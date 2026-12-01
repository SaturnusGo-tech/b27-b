import { Injectable } from "@nestjs/common";

import { StateConflictError } from "../../../../../shared/errors/exceptions/conflict/conflict.error";
import { PostgresDatabaseService } from "../../../../../shared/persistence/postgres/services/postgres-database/postgres-database.service";
import { ProgressEventFactoryService } from "../../../../../sub-modules/progress/events/services/progress-event-factory/progress-event-factory.service";
import { ProgressPublisherService } from "../../../../../sub-modules/progress/events/services/progress-publisher/progress-publisher.service";
import { AnalysisJobsRepository } from "../../../execution/repositories/analysis-jobs/analysis-jobs.repository";
import type { AnalysisExecutionJobFailure } from "../../../execution/types/analysis-job/model/analysis-job.types";
import { AnalysisSessionsRepository } from "../../repositories/analysis-sessions/analysis-sessions.repository";
import { AnalysisScopeRunsRepository } from "../../repositories/analysis-scope-runs/analysis-scope-runs.repository";
import { AnalysisSessionStatus } from "../../types/analysis-session-status/analysis-session-status";
import type { AnalysisSessionRecord } from "../../types/analysis-session/analysis-session.types";

const CANCELLATION_FAILURE: AnalysisExecutionJobFailure = {
  code: "ANALYSIS_CANCELLED_BY_USER",
  message: "Analysis was cancelled by user request",
  retryable: false,
  category: "user_action",
};

@Injectable()
export class AnalysisSessionCancelService {
  public constructor(
    private readonly database: PostgresDatabaseService,
    private readonly sessions: AnalysisSessionsRepository,
    private readonly jobs: AnalysisJobsRepository,
    private readonly scopeRuns: AnalysisScopeRunsRepository,
    private readonly events: ProgressEventFactoryService,
    private readonly publisher: ProgressPublisherService,
  ) {}

  async cancel(sessionId: string): Promise<AnalysisSessionRecord> {
    const before = await this.sessions.findBySessionId(sessionId);
    if (!before) {
      throw new StateConflictError(
        "ANALYSIS_SESSION_CANCEL_TARGET_NOT_FOUND",
        "Analysis session does not exist",
        { sessionId },
      );
    }

    if (this.isTerminal(before.status)) {
      return before;
    }

    const changed = await this.database.transaction(async () => {
      await this.jobs.cancelBySessionId(sessionId, CANCELLATION_FAILURE);
      const sessionChanged = await this.sessions.cancel(sessionId, {
        code: CANCELLATION_FAILURE.code,
        message: CANCELLATION_FAILURE.message,
      });
      await this.scopeRuns.releaseActiveReservations(sessionId);

      if (sessionChanged) {
        await this.publisher.publish(
          sessionId,
          this.events.sessionCancelled("user_request"),
        );
      }

      return sessionChanged;
    });

    const after = await this.sessions.findBySessionId(sessionId);
    if (after) return after;

    throw new StateConflictError(
      changed
        ? "ANALYSIS_SESSION_CANCELLED_BUT_NOT_READABLE"
        : "ANALYSIS_SESSION_CANCEL_SKIPPED",
      "Analysis session cancellation state could not be read",
      { sessionId },
    );
  }

  private isTerminal(status: AnalysisSessionStatus): boolean {
    return (
      status === AnalysisSessionStatus.Completed ||
      status === AnalysisSessionStatus.CompletedWithWarnings ||
      status === AnalysisSessionStatus.Failed ||
      status === AnalysisSessionStatus.Cancelled
    );
  }
}
