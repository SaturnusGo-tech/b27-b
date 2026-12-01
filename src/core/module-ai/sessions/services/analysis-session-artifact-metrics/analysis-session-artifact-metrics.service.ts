import { Injectable } from "@nestjs/common";

import type { AnalysisResultArtifact } from "../../../analysis/types/analysis-result/analysis-result.types";
import type { RequirementsReviewArtifact } from "../../../analysis/types/requirements-review/requirements-review.types";

@Injectable()
export class AnalysisSessionArtifactMetricsService {
  summarize(result: AnalysisResultArtifact): Readonly<{
    findings: number;
    questions: number;
    testCases: number;
  }> {
    return {
      findings: this.countFindings(result.requirementsReview),
      questions: result.requirementsReview?.questions.length ?? 0,
      testCases: result.testCases?.cases.length ?? 0,
    };
  }

  private countFindings(review: RequirementsReviewArtifact | null): number {
    if (!review) {
      return 0;
    }

    return (
      review.risks.length +
      review.ambiguities.length +
      review.contradictions.length +
      review.gaps.length +
      review.dependencies.length +
      review.nonTestableAreas.length +
      review.criticalChecks.length
    );
  }
}
