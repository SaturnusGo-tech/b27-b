import { Injectable } from "@nestjs/common";

import { StateConflictError } from "../../../../../shared/errors/exceptions/conflict/conflict.error";
import { DomainValidationError } from "../../../../../shared/errors/exceptions/validation/validation.error";
import type {
  AnalysisSessionRecord,
  CreateAnalysisSessionInput,
} from "../../types/analysis-session/analysis-session.types";
import { AnalysisSessionStatus } from "../../types/analysis-session-status/analysis-session-status";
import type { RetryFailedAnalysisSessionDto } from "../../dto/create-analysis-session/create-analysis-session.dto";
import { AnalysisSessionCreateService } from "../analysis-session-create/analysis-session-create.service";
import { AnalysisSessionReadService } from "../analysis-session-read/analysis-session-read.service";

@Injectable()
export class AnalysisSessionRetryService {
  public constructor(
    private readonly readService: AnalysisSessionReadService,
    private readonly createService: AnalysisSessionCreateService,
  ) {}

  async retryFailed(
    sessionId: string,
    userId: string,
    dto: RetryFailedAnalysisSessionDto,
  ): Promise<AnalysisSessionRecord> {
    const failedSession = await this.readService.get(sessionId, userId);

    if (failedSession.status !== AnalysisSessionStatus.Failed) {
      throw new StateConflictError(
        "ANALYSIS_SESSION_RETRY_NOT_ALLOWED",
        "Only failed analysis sessions can be retried",
        { sessionId, status: failedSession.status },
      );
    }

    return this.createService.createFromInput(
      this.createRetryInput(failedSession, dto),
      userId,
    );
  }

  private createRetryInput(
    session: AnalysisSessionRecord,
    dto: RetryFailedAnalysisSessionDto,
  ): CreateAnalysisSessionInput {
    const selectedReferences = this.resolveTrackerReferences(
      session,
      dto.trackerReferences,
    );
    const selectedReferenceSet = new Set(
      selectedReferences.map((item) => item.reference),
    );

    return {
      ...session.request,
      trackerReferences: selectedReferences,
      documentationBindings: session.request.documentationBindings.filter((binding) =>
        selectedReferenceSet.has(binding.trackerReference),
      ),
      idempotencyKey: null,
    };
  }

  private resolveTrackerReferences(
    session: AnalysisSessionRecord,
    requestedReferences: readonly string[] | undefined,
  ): CreateAnalysisSessionInput["trackerReferences"] {
    if (!requestedReferences || requestedReferences.length === 0) {
      return session.request.trackerReferences;
    }

    const referencesByValue = new Map(
      session.request.trackerReferences.map((item) => [item.reference, item]),
    );
    const resolved = requestedReferences.map((reference) =>
      referencesByValue.get(reference),
    );

    if (resolved.some((item) => !item)) {
      throw new DomainValidationError(
        "ANALYSIS_SESSION_RETRY_REFERENCE_UNKNOWN",
        "Retry request contains a tracker reference that does not belong to the failed analysis session",
      );
    }

    const deduped = new Map(
      resolved.map((item) => [item!.reference, item!]),
    );

    return [...deduped.values()];
  }
}
