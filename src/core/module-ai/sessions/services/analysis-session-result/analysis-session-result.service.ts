import { Injectable } from "@nestjs/common";

import { StateConflictError } from "../../../../../shared/errors/exceptions/conflict/conflict.error";
import type { AnalysisResultArtifact } from "../../../analysis/types/analysis-result/analysis-result.types";
import { RequirementsReviewItemIdentityService } from "../../../analysis/services/requirements-review-item-identity/requirements-review-item-identity.service";
import { ReviewAnalyticsFocusService } from "../../../analysis/services/review-analytics-focus/review-analytics-focus.service";
import { StructuredLoggerService } from "../../../../../shared/observability/services/structured-logger/structured-logger.service";
import { AnalysisSessionReadService } from "../analysis-session-read/analysis-session-read.service";

@Injectable()
export class AnalysisSessionResultService {
  public constructor(
    private readonly readService: AnalysisSessionReadService,
    private readonly reviewItemIdentity: RequirementsReviewItemIdentityService,
    private readonly reviewAnalyticsFocus: ReviewAnalyticsFocusService,
    private readonly logger: StructuredLoggerService,
  ) {}

  async get(
    sessionId: string,
    userId: string,
  ): Promise<AnalysisResultArtifact> {
    const session = await this.readService.get(sessionId, userId);
    if (!session.result) {
      throw new StateConflictError(
        "ANALYSIS_RESULT_NOT_READY",
        "Analysis result is not ready for this session",
      );
    }
    return this.safeDecorateResult(session.result, sessionId);
  }

  private safeDecorateResult(
    result: AnalysisResultArtifact,
    sessionId: string,
  ): AnalysisResultArtifact {
    try {
      return this.reviewAnalyticsFocus.decorateResult(
        this.reviewItemIdentity.decorateResult(result),
      );
    } catch (error) {
      this.logger.warn("Analysis result decoration failed; returning stored artifact", {
        module: "core/module-ai/sessions",
        operation: "analysis_result_read",
        sessionId,
        errorName: error instanceof Error ? error.name : "UnknownError",
      });

      return {
        ...result,
        reviewAnalyticsFocus: null,
        topIssuesRequirementsReview: null,
        scopes: result.scopes.map((scope) => ({
          ...scope,
          reviewAnalyticsFocus: null,
          topIssuesRequirementsReview: null,
        })),
      };
    }
  }
}
